const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { makeDatabase, asUser, action } = require("./database-harness.cjs");
async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  const ids = {
      host: randomUUID(),
      admin: randomUUID(),
      peer: randomUUID(),
      member: randomUUID(),
      other: randomUUID(),
      owner: randomUUID(),
    },
    room = randomUUID();
  let n = 22000;
  for (const [name, id] of Object.entries(ids)) {
    await db.query("insert into auth.users(id)values($1)", [id]);
    await db.query(
      "insert into public.profiles(id,public_id,username,display_name,role,unlimited_system_spend)values($1,$2,$3,$3,$4,$5)",
      [
        id,
        name === "owner" ? 1000 : ++n,
        name,
        name === "owner" ? "owner" : "user",
        name === "owner",
      ],
    );
  }
  await db.query(
    "insert into public.rooms(id,created_by,name,is_live,is_private,seat_count)values($1,$2,'Test live',true,false,8)",
    [room, ids.host],
  );
  const call = (who, fn, params) =>
    asUser(
      db,
      ids[who],
      async () => (await db.query(fn, params)).rows[0]?.result,
    );
  const session = (who, a, p = {}) =>
    call(who, "select public.room_session($1,$2,$3) result", [room, a, p]);
  const visits = {};
  for (const who of Object.keys(ids)) {
    visits[who] = randomUUID();
    assert.equal(
      (await session(who, "join", { visitId: visits[who] })).ok,
      true,
    );
  }
  await db.query(
    "update public.room_members set room_role='cohost',seat_number=2 where room_id=$1 and user_id=$2",
    [room, ids.admin],
  );
  await db.query(
    "update public.room_members set room_role='moderator',seat_number=3 where room_id=$1 and user_id=$2",
    [room, ids.peer],
  );
  await db.query(
    "update public.room_members set room_role='speaker',seat_number=4,mic_muted=false where room_id=$1 and user_id=$2",
    [room, ids.member],
  );
  const mod = (who, target, a, minutes = null) =>
    call(who, "select public.moderate_room_member($1,$2,$3,$4,null) result", [
      room,
      ids[target],
      a,
      minutes,
    ]);
  const mic = (who, a, p = {}) =>
    call(who, "select public.room_mic_action($1,$2,$3) result", [room, a, p]);
  const voice = (who) =>
    call(who, "select public.room_voice_state($1) result", [room]);
  return { db, ids, room, mod, mic, voice, session, visits };
}
test(
  "room hierarchy: host beats room admins, admins moderate regular members, peers/host/platform owner protected",
  { timeout: 60000 },
  async (t) => {
    const { mod, voice } = await setup(t);
    for (const actor of ["admin", "peer", "member"])
      for (const target of ["host", "admin", "peer", "owner"])
        await assert.rejects(
          () => mod(actor, target, "mute"),
          /cannot moderate|yourself/,
        );
    await assert.rejects(() => mod("host", "owner", "kick"), /cannot moderate/);
    await mod("host", "admin", "mute", 5);
    assert.equal((await voice("admin")).canPublish, false);
    await mod("admin", "member", "mute", 5);
    assert.equal((await voice("member")).moderationMuted, true);
    await assert.rejects(
      () => mod("admin", "other", "room_block", 5),
      /Only the host/,
    );
    await mod("host", "peer", "kick");
    await assert.rejects(() => voice("peer"), /Join a live room/);
    await assert.rejects(() => mod("peer", "member", "mute"), /Join the room/);
  },
);
test(
  "durable mute blocks self-unmute, mic requests and acceptance; expiry permits consent-based unmute",
  { timeout: 60000 },
  async (t) => {
    const { db, ids, room, mod, mic, voice, session, visits } = await setup(t);
    await mod("host", "member", "mute", 15);
    await assert.rejects(
      () => mic("member", "self_mute", { muted: false }),
      /restricted/,
    );
    await mic("member", "leave_mic");
    await assert.rejects(() => mic("member", "request"), /restricted/);
    await session("member", "leave", { visitId: visits.member });
    await session("member", "join", { visitId: randomUUID() });
    assert.equal((await voice("member")).moderationMuted, true);
    await db.query(
      "insert into public.room_mic_requests(room_id,user_id,status)values($1,$2,'pending')",
      [room, ids.member],
    );
    await assert.rejects(
      () => mic("host", "accept", { targetUserId: ids.member }),
      /Release the member mute/,
    );
    await db.query(
      "update private.room_mutes set expires_at=now()-interval '1 second' where user_id=$1",
      [ids.member],
    );
    assert.equal((await voice("member")).moderationMuted, false);
    await mic("host", "accept", { targetUserId: ids.member });
    assert.equal((await voice("member")).micMuted, true);
    await mic("member", "self_mute", { muted: false });
    assert.equal((await voice("member")).micMuted, false);
    await mod("host", "member", "mute");
    await mod("host", "member", "unmute");
    assert.equal((await voice("member")).moderationMuted, false);
    assert.equal((await voice("member")).micMuted, true);
  },
);
test(
  "timed kick rejects rejoin until expiry; permanent block requires explicit host release",
  { timeout: 60000 },
  async (t) => {
    const { db, ids, room, mod, session, visits } = await setup(t);
    await mod("admin", "member", "kick", 5);
    assert.equal(
      (await session("member", "heartbeat", { visitId: visits.member })).code,
      "blocked",
    );
    assert.equal(
      (await session("member", "join", { visitId: randomUUID() })).code,
      "blocked",
    );
    await db.query(
      "update public.room_bans set expires_at=now()-interval '1 second' where room_id=$1 and user_id=$2",
      [room, ids.member],
    );
    assert.equal(
      (await session("member", "join", { visitId: randomUUID() })).ok,
      true,
    );
    await mod("host", "member", "room_block");
    assert.equal(
      (await session("member", "join", { visitId: randomUUID() })).code,
      "blocked",
    );
    await assert.rejects(
      () => mod("admin", "member", "room_unblock"),
      /Only the host/,
    );
    await mod("host", "member", "room_unblock");
    assert.equal(
      (await session("member", "join", { visitId: randomUUID() })).ok,
      true,
    );
    const log = (
      await db.query(
        "select action,expires_at from public.room_moderation_actions order by created_at",
      )
    ).rows;
    assert.ok(log.some((x) => x.action === "kick" && x.expires_at));
    assert.ok(log.some((x) => x.action === "room_block" && !x.expires_at));
  },
);
test(
  "invalid timers, stale targets, direct writes and mic hierarchy bypasses fail closed",
  { timeout: 60000 },
  async (t) => {
    const { db, ids, room, mod, mic, session, visits } = await setup(t);
    for (const duration of [0, -1, 43201])
      await assert.rejects(
        () => mod("host", "member", "mute", duration),
        /Timer/,
      );
    await assert.rejects(() => mod("host", "member", "unmute", 5), /Timer/);
    await assert.rejects(() => mod("host", "member", "arbitrary"), /Invalid/);
    await assert.rejects(
      () => mic("admin", "remove_mic", { targetUserId: ids.host }),
      /cannot moderate/,
    );
    await assert.rejects(
      () => mic("admin", "remove_mic", { targetUserId: ids.peer }),
      /cannot moderate/,
    );
    await mic("host", "remove_mic", { targetUserId: ids.admin });
    assert.equal(
      (
        await db.query(
          "select room_role from public.room_members where user_id=$1",
          [ids.admin],
        )
      ).rows[0].room_role,
      "cohost",
    );
    await asUser(db, ids.member, async () => {
      await assert.rejects(
        () =>
          db.query(
            "update public.room_members set mic_muted=false,moderation_muted=false where user_id=$1",
            [ids.member],
          ),
        /permission denied/,
      );
      await assert.rejects(
        () => db.query("select * from private.room_mutes"),
        /permission denied/,
      );
      await assert.rejects(
        () =>
          db.query("select private.room_session_base_388($1,'join','{}')", [
            room,
          ]),
        /permission denied/,
      );
    });
    await asUser(
      db,
      ids.admin,
      async () =>
        await assert.rejects(
          () =>
            db.query(
              "insert into public.room_live_settings(room_id,mute_all)values($1,true)",
              [room],
            ),
          /row-level security/,
        ),
    );
    await session("member", "leave", { visitId: visits.member });
    await assert.rejects(() => mod("host", "member", "kick"), /left the room/);
    assert.equal(
      (await db.query("select count(*) n from public.room_moderation_actions"))
        .rows[0].n,
      0,
    );
  },
);
test(
  "personal blocks are account scoped and do not grant room moderation privileges",
  { timeout: 60000 },
  async (t) => {
    const { db, ids, room, mod } = await setup(t);
    await asUser(db, ids.member, () =>
      action(db, "block", { userId: ids.admin, blocked: true }),
    );
    assert.equal(
      (
        await db.query(
          "select count(*) n from public.user_blocks where blocker_id=$1",
          [ids.member],
        )
      ).rows[0].n,
      1,
    );
    assert.equal(
      (
        await db.query(
          "select count(*) n from public.room_members where room_id=$1",
          [room],
        )
      ).rows[0].n,
      6,
    );
    await assert.rejects(
      () => mod("member", "admin", "kick"),
      /cannot moderate/,
    );
    await asUser(db, ids.member, () =>
      action(db, "block", { userId: ids.admin, blocked: false }),
    );
    assert.equal(
      (await db.query("select count(*) n from public.user_blocks")).rows[0].n,
      0,
    );
  },
);

test('individual mic controls enforce hierarchy, lock capture, preserve consent and detect changed occupants', {timeout:60000}, async t => {
 const {db,ids,room,mic,voice,session,visits}=await setup(t);
 const seat=(who,action,number=null,target=null)=>asUser(db,ids[who],()=>db.query('select public.room_seat_control($1,$2,$3,$4)',[room,action,number,target?ids[target]:null]));
 await seat('admin','mute',4,'member');
 assert.equal((await voice('member')).canPublish,false);
 await assert.rejects(()=>mic('member','self_mute',{muted:false}),/restricted/);
 await seat('admin','unmute',4,'member');
 assert.equal((await voice('member')).canPublish,true);
 assert.equal((await voice('member')).micMuted,true,'admin release never activates capture');
 await mic('member','self_mute',{muted:false});
 assert.equal((await voice('member')).micMuted,false);
 await seat('admin','lock',4,'member');
 assert.equal((await voice('member')).canPublish,false);
 await assert.rejects(()=>seat('admin','unmute',4,'member'),/Unlock/);
 await assert.rejects(()=>mic('member','self_mute',{muted:false}),/restricted/);
 await seat('admin','unlock',4,'member');
 assert.equal((await voice('member')).micMuted,true);
 assert.equal((await voice('member')).canPublish,true);
 for(const [number,target] of [[1,'host'],[3,'peer']])
  for(const action of ['mute','unmute','lock','unlock']) await assert.rejects(()=>seat('admin',action,number,target),/cannot moderate/);
 await seat('host','mute',2,'admin');
 assert.equal((await voice('admin')).canPublish,false);
 await seat('host','unmute',2,'admin');
 await seat('host','lock',2,'admin');
 assert.equal((await voice('admin')).canPublish,false);
 await seat('host','unlock',2,'admin');
 await assert.rejects(()=>seat('member','lock',5),/Only a host/);
 await assert.rejects(()=>seat('admin','lock',0),/Invalid mic seat/);
 await assert.rejects(()=>seat('host','lock',4,'other'),/person on this mic changed/);
 await assert.rejects(()=>seat('host','lock',4),/person on this mic changed/);
 await assert.rejects(()=>seat('host','lock',7,'member'),/person on this mic changed/);
 await seat('admin','lock_empty');
 const states=(await db.query('select seat_number,locked from public.room_seat_states where room_id=$1 order by seat_number',[room])).rows;
 assert.deepEqual(states.filter(x=>x.locked).map(x=>x.seat_number),[5,6,7,8]);
 await mic('other','request',{preferredSeat:5});
 await assert.rejects(()=>mic('admin','accept',{targetUserId:ids.other}),/No open mic/);
 await seat('admin','unlock',5);
 await mic('admin','accept',{targetUserId:ids.other});
 assert.equal((await db.query('select seat_number from public.room_members where user_id=$1',[ids.other])).rows[0].seat_number,5);
 await seat('admin','unlock_empty');
 assert.equal((await db.query('select count(*) n from public.room_seat_states where room_id=$1 and locked',[room])).rows[0].n,0);
 await session('admin','leave',{visitId:visits.admin});
 await assert.rejects(()=>seat('admin','mute',4,'member'),/Join the room/);
 await asUser(db,ids.member,()=>assert.rejects(()=>db.query('update public.room_seat_states set locked=true where room_id=$1',[room]).then(async()=>{
   const rows=await db.query('select count(*) n from public.room_seat_states where room_id=$1 and locked',[room]);
   if(Number(rows.rows[0].n)===0)throw Error('RLS denied modification');
 }),/RLS|row-level security|permission denied/));
});

test('host remains able to unmute while guests are muted; admin changes are checked and announced; 30-day timers persist',{timeout:60000},async(t)=>{
 const {db,ids,room,mic,voice,mod}=await setup(t);
 await db.query('insert into public.room_live_settings(room_id,mute_all)values($1,true) on conflict(room_id)do update set mute_all=true',[room]);
 await mic('host','self_mute',{muted:false});assert.equal((await voice('host')).micMuted,false);assert.equal((await voice('host')).canPublish,true);
 await assert.rejects(()=>mic('member','self_mute',{muted:false}),/restricted/);
 const admin=(who,target,enabled)=>asUser(db,ids[who],()=>db.query('select public.room_admin($1,$2,$3)',[room,ids[target],enabled]));
 await assert.rejects(()=>admin('admin','member',true),/Only the host/);
 await admin('host','member',true);await admin('host','member',false);
 const notices=await asUser(db,ids.host,()=>db.query("select public.room_social($1,'snapshot','{}') value",[room]));
 assert.ok(notices.rows[0].value.notices.some(n=>n.kind==='admin_added'&&n.user_id===ids.member));
 assert.ok(notices.rows[0].value.notices.some(n=>n.kind==='admin_removed'&&n.user_id===ids.member));
 await assert.rejects(()=>admin('host','owner',true),/cannot moderate/);
 await mod('host','member','kick',43200);
 const expiry=(await db.query("select expires_at>now()+interval '29 days' valid from public.room_bans where room_id=$1 and user_id=$2",[room,ids.member])).rows[0];assert.equal(expiry.valid,true);
});

test('only owner assigns two revocable staff positions; direct roles and payouts remain protected',{timeout:60000},async(t)=>{
 const {db,ids,room,mod}=await setup(t);
 const staff=(who,a,slot=null,user=null)=>asUser(db,ids[who],async()=> (await db.query('select public.platform_staff($1,$2,$3) result',[a,slot,user?ids[user]:null])).rows[0].result);
 assert.deepEqual((await staff('owner','list')).map(s=>s.userId),[null,null]);
 await assert.rejects(()=>staff('host','assign',1,'member'),/Only the owner/);
 const first=await staff('owner','assign',1,'member');assert.equal(first[0].userId,ids.member);
 await staff('owner','assign',2,'other');
 await assert.rejects(()=>staff('owner','assign',3,'admin'),/position 1 or 2/);
 await assert.rejects(()=>staff('member','revoke',2),/Only the owner/);
 await assert.rejects(()=>staff('owner','assign',1,'owner'),/regular account/);
 await asUser(db,ids.host,()=>db.query("update public.profiles set role='super_admin' where id=$1",[ids.host]));
 assert.equal((await db.query("select role from public.profiles where id=$1",[ids.host])).rows[0].role,"user");
 for(const target of ['member','other'])for(const actor of ['host','admin','peer'])await assert.rejects(()=>mod(actor,target,'mute'),/cannot moderate/);
 await assert.rejects(()=>mod('member','owner','kick'),/cannot moderate/);
 await assert.rejects(()=>mod('member','other','kick'),/cannot moderate/);
 await mod('member','host','mute');await mod('owner','member','mute');
 await assert.rejects(()=>asUser(db,ids.member,()=>action(db,'admin_action',{action:'payout_approve',id:randomUUID(),note:'Reviewed request'})),/Only the owner/);
 for(const a of ['block','report'])await asUser(db,ids.host,()=>action(db,a,{userId:ids.member,category:'other',note:'Test'}));
 await staff('owner','revoke',1);assert.equal((await db.query('select role from public.profiles where id=$1',[ids.member])).rows[0].role,'user');
 await assert.rejects(()=>mod('member','host','mute'),/cannot moderate|Moderator/);
 await staff('owner','assign',1,'admin');assert.equal((await staff('owner','list'))[0].userId,ids.admin);
 assert.equal(Number((await db.query("select count(*) n from public.profiles where role='super_admin'")).rows[0].n),2);
});

test('invisible staff are hidden from presence and social snapshots and cannot publish or request a mic',{timeout:60000},async(t)=>{
 const {db,ids,room,mic,voice}=await setup(t);
 const visibility=(who,value=null)=>asUser(db,ids[who],async()=> (await db.query('select public.room_visibility($1,$2) result',[room,value])).rows[0].result);
 await assert.rejects(()=>visibility('host',true),/reserved/);
 await asUser(db,ids.owner,()=>db.query("select public.platform_staff('assign',1,$1)",[ids.member]));
 assert.equal((await visibility('member',true)).invisible,true);
 const present=await asUser(db,ids.host,()=>db.query('select user_id from public.room_members where room_id=$1',[room]));assert.ok(!present.rows.some(r=>r.user_id===ids.member));
 const snapshot=await asUser(db,ids.host,async()=> (await db.query("select public.room_social($1,'snapshot','{}') result",[room])).rows[0].result);
 assert.ok(!snapshot.identities.some(i=>i.user_id===ids.member));assert.ok(!snapshot.notices.some(i=>i.user_id===ids.member));
 assert.ok(snapshot.identities.every(i=>Number.isInteger(i.level)&&Array.isArray(i.badges)));
 assert.equal((await voice('member')).canPublish,false);
 await assert.rejects(()=>mic('member','request',{}),/Become visible/);
 await assert.rejects(()=>asUser(db,ids.member,()=>db.query("insert into public.room_messages(room_id,user_id,body)values($1,$2,'hello')",[room,ids.member])),/row-level security/);
 await db.query("update public.room_members set seat_number=5,room_role='speaker',mic_muted=false where room_id=$1 and user_id=$2",[room,ids.member]);
 assert.equal((await voice('member')).canPublish,false);
 assert.equal((await db.query('select seat_number from public.room_members where room_id=$1 and user_id=$2',[room,ids.member])).rows[0].seat_number,null);
 await visibility('member',false);await mic('member','request',{});
 const after=await asUser(db,ids.host,()=>db.query('select user_id from public.room_members where room_id=$1',[room]));assert.ok(after.rows.some(r=>r.user_id===ids.member));
});

test('host edits room identity; room admins and peers cannot alter privileged creators',{timeout:60000},async(t)=>{
 const {db,ids,room,voice}=await setup(t);
 const edit=(who,name)=>asUser(db,ids[who],()=>db.query('select public.edit_room($1,$2,null)',[room,name]));
 await edit('host','Our new room');assert.equal((await db.query('select name from public.rooms where id=$1',[room])).rows[0].name,'Our new room');
 await assert.rejects(()=>edit('admin','No permission'),/Only the host/);
 await asUser(db,ids.owner,()=>db.query("select public.platform_staff('assign',1,$1)",[ids.member]));
 await db.query("update public.room_members set seat_number=4,room_role='speaker',mic_muted=false where room_id=$1 and user_id=$2",[room,ids.member]);
 await asUser(db,ids.host,()=>db.query('update public.room_live_settings set mute_all=true where room_id=$1',[room]));
 assert.equal((await voice('member')).canPublish,true);
 const staffRoom=randomUUID();await db.query("insert into public.rooms(id,created_by,name,is_live,is_private,seat_count)values($1,$2,'Staff room',true,false,8)",[staffRoom,ids.owner]);
 await asUser(db,ids.member,()=>db.query("select public.room_session($1,'join',$2)",[staffRoom,{visitId:randomUUID()}]));
 await assert.rejects(()=>asUser(db,ids.member,()=>db.query("select public.edit_room($1,'Forbidden',null)",[staffRoom])),/Only the host/);
 const changed=await asUser(db,ids.member,()=>db.query("update public.rooms set name='Forbidden' where id=$1 returning id",[staffRoom]));assert.equal(changed.rows.length,0);
 await assert.rejects(()=>asUser(db,ids.member,()=>db.query("select public.room_game_action($1,'create',$2)",[staffRoom,{game:'quiz'}])),/host starts/);
});
