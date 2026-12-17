import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { asSnapshot, parameters, publicConfig, roles, sections } from "./model.ts";
import type { Change, Item, Section, Snapshot } from "./model.ts";
import "./style.css";

const config = publicConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
const client = config && createClient(config.url, config.key, {
  auth: { storage: window.sessionStorage, flowType: "pkce" },
});
const time = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function Brand() {
  return <div className="brand"><svg viewBox="0 0 42 42" aria-hidden="true">
    <rect width="42" height="42" rx="14" fill="#bcb2ff"/>
    <path d="M9 19v4m6-10v16m6-21v26m6-20v14m6-10v6" stroke="#191830" strokeWidth="3.3" strokeLinecap="round"/>
  </svg>Snugglee <span>Staff</span></div>;
}

function App() {
  const [user, setUser] = useState<string | null | undefined>(undefined);
  const [issue, setIssue] = useState(false);
  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, session) => setUser(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  if (client && user) return <Console key={user} db={client}/>;
  return <main className="gate"><section><Brand/>
    <h1>{!client ? "Setup required" : user === undefined ? "Checking session…" : "Staff sign-in"}</h1>
    <p>{!client ? "Connect the staging project and its publishable key to enable sign-in."
      : "Use the Google account linked to your assigned staff profile."}</p>
    {client && user === null && <button className="primary" onClick={async () => {
      try {
        const {error} = await client.auth.signInWithOAuth({provider:"google", options:{redirectTo:window.location.origin + "/"}});
        if (error) setIssue(true);
      } catch { setIssue(true); }
    }}>Continue with Google →</button>}
    {issue && <p role="alert">Sign-in unavailable. Check your connection and retry.</p>}
  </section></main>;
}

function Console({db}: {db: SupabaseClient}) {
  const [data,setData] = useState<Snapshot | null>(null);
  const [section,setSection] = useState<Section>("Gifts");
  const [pending,setPending] = useState<Change | null>(null);
  const [busy,setBusy] = useState(true);
  const [note,setNote] = useState("");
  const request = useRef(0);
  const lock = useRef(false);

  async function load(message = "") {
    const seq = ++request.current;
    setBusy(true);
    try {
      const result = await db.rpc("staff_console",{p_action:"overview"});
      if (seq !== request.current) return;
      const snapshot = !result.error && asSnapshot(result.data);
      if (!snapshot) throw Error();
      const available: readonly Section[] = sections[snapshot.role];
      setSection(s => available.includes(s) ? s : available[0]);
      setData(snapshot);
      setNote(message);
    } catch {
      if (seq !== request.current) return;
      setData(null);
      setPending(null);
      setNote("Can’t confirm staff access. Check your connection and role before retrying.");
    } finally {
      if (seq === request.current) setBusy(false);
    }
  }

  useEffect(() => {
    void load();
    function checkVisibility() {
      if (document.hidden) {
        ++request.current;
        setPending(null);
        setData(null);
        setNote("");
        setBusy(true);
      } else void load();
    }
    document.addEventListener("visibilitychange",checkVisibility);
    return () => {
      ++request.current;
      document.removeEventListener("visibilitychange",checkVisibility);
    };
  }, []);

  async function submit(change: Change, reason: string) {
    if (busy || lock.current || document.hidden) return;
    lock.current = true;
    setBusy(true);
    let status = "Change unconfirmed. Verify the current state before retrying.";
    try {
      const {data:result,error} = await db.rpc("staff_console",parameters(change,reason));
      if (!error && result?.ok) status = "Saved to staff history.";
    } catch { /* Re-read authoritative state even after a timeout. */ }
    finally {
      lock.current = false;
      setPending(null);
      if (!document.hidden) await load(status);
    }
  }

  return <div className="shell">
    <header><Brand/><div className="tools">
      <button onClick={()=>void load()} disabled={busy}>{busy ? "Checking…" : "Refresh"}</button>
      <button onClick={async()=>{
        ++request.current; setData(null); setPending(null);
        const { error } = await db.auth.signOut({scope:"local"});
        if (error) setNote("Sign-out failed. Close this tab to clear its session.");
      }}>Sign out</button>
    </div></header>
    {note && <p className="note" role="status">{note}</p>}
    {data && <>
      <div className="identity"><strong>{roles[data.role]}</strong><span>Checked {time(data.checkedAt)}</span></div>
      <nav aria-label="Staff tools">{sections[data.role].map(name=>
        <button key={name} aria-current={section===name ? "page" : undefined} onClick={()=>{setSection(name);setNote("");}}>{name}</button>)}</nav>
      <main>
        <Panel key={section} data={data} section={section} act={c=>{if(!busy)setPending(c);}}/>
      </main>
    </>}
    {pending && <Confirm change={pending} busy={busy} close={()=>setPending(null)} submit={reason=>void submit(pending,reason)}/>}
  </div>;
}

function Confirm({change,busy,close,submit}: {change:Change;busy:boolean;close:()=>void;submit:(reason:string)=>void}) {
  const [reason,setReason] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)close();}} aria-labelledby="confirm-title">
    <form onSubmit={e=>{e.preventDefault();if(reason.trim().length>=5)submit(reason);}}>
      <div className="small">Confirm change</div>
      <h2 id="confirm-title">{change.label}</h2>
      <label>Reason for staff history<textarea autoFocus value={reason} onChange={e=>setReason(e.target.value)}
        rows={3} required minLength={5} maxLength={250} placeholder="Leave out private details"/></label>
      <div className="tools"><button type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="primary" disabled={busy || reason.trim().length<5}>{busy?"Saving…":"Confirm"}</button></div>
    </form>
  </dialog>;
}

function Empty({children}: {children:React.ReactNode}) {
  return <p className="empty">{children}</p>;
}

function Panel({data,section,act}:{data:Snapshot;section:Section;act:(c:Change)=>void}) {
  const [filter,setFilter] = useState("All");
  const [search,setSearch] = useState("");
  const [member,setMember] = useState("");
  const gifts = data.gifts ?? [];
  const visible = gifts.filter(g=>(filter==="All" || g.currency===filter) &&
    g.name.toLowerCase().includes(search.trim().toLowerCase()));
  function toggle(item:Item,action:"gift"|"banner") {
    const label = item.active ? "Pause" : "Activate";
    return <button aria-label={label+" "+item.name} onClick={()=>act({label:label+" “"+item.name+"”?",
      action,id:item.id,active:!item.active})}>{label}</button>;
  }
  function manager(publicId:number,active:boolean) {
    act({action:"manager",publicId,active,label:(active?"Give store access to #":"Remove store access from #")+publicId+"?"});
  }
  const memberOK = /^[1-9]\d{0,14}$/.test(member) && !data.managers?.includes(Number(member));
  return <>
    <h1>{section}</h1>
    {section==="Gifts" && <>
      <p>Members earn 10 XP per Coin and 1 XP per 10 Crystals. Staff sends earn zero XP.</p>
      <div className="filter"><div className="tools">{["All","COIN","CRYSTAL"].map(x=>
        <button key={x} aria-pressed={x===filter} onClick={()=>setFilter(x)}>{x==="All"?x:x==="COIN"?"Coins":"Crystals"}</button>)}</div>
        <input type="search" aria-label="Search gifts" placeholder="Search gifts" value={search} onChange={e=>setSearch(e.target.value)}/>
      </div>
      <div className="cards">{visible.map(g=><article key={g.id}>
        <div className="spread"><span className={g.currency}>{g.currency==="COIN"?"●  Coins":"◆  Crystals"}</span><Status active={g.active}/></div>
        <h2>{g.name}</h2>
        <div className="spread"><strong className="price">{Number(g.price).toLocaleString()}</strong>{toggle(g,"gift")}</div>
      </article>)}</div>
      {!visible.length && <Empty>No matching gifts.</Empty>}
    </>}
    {section==="Campaigns" && <>
      <h2>Home banners</h2><p>Activation respects each banner’s scheduled dates.</p>
      {data.banners?.map(b=><article className="spread" key={b.id}><strong>{b.name}</strong>
        <div className="tools"><Status active={b.active}/>{toggle(b,"banner")}</div></article>)}
      {!data.banners?.length && <Empty>No banners to display.</Empty>}
      <h2>Events</h2><p>Read-only schedule. Promoting an event can send a global announcement.</p>
      {data.events?.map(e=><article key={e.id} className="spread"><strong>{e.name}</strong><span>{time(e.starts_at)}</span></article>)}
      {!data.events?.length && <Empty>No upcoming events.</Empty>}
    </>}
    {section==="Reports" && <>
      <p>Up to 100 open cases, with child safety first. Changing report status leaves the room and account unchanged.</p>
      {data.reports?.map(r=><article key={r.id}>
        <div className="spread"><strong>{r.category.replaceAll("_"," ")} · {r.status}</strong><span>{time(r.created_at)}</span></div>
        <p dir="auto">{r.details || "No details provided"}</p>
        <code>Room {r.room_id ?? "unlinked"} · Case {r.id}</code>
        <div className="tools">{(r.status==="open" ? ["reviewing"] as const : ["resolved","dismissed"] as const).map(status=>{
          const name=status==="reviewing"?"Start review":status==="resolved"?"Resolve":"Dismiss";
          return <button key={status} onClick={()=>act({label:name+" · "+r.category+" #"+r.id.slice(0,8)+"?",
            action:"report",id:r.id,previous:r.status,status})}>{name}</button>;
        })}</div>
      </article>)}
      {!data.reports?.length && <Empty>No open reports.</Empty>}
    </>}
    {section==="Coin packs" && <>
      <p>Billing {data.billing?.enabled?"enabled":"disabled"} · {data.billing?.environment ?? "Status unavailable"} · Read-only store mappings</p>
      {data.products?.map(p=><article key={p.store+p.product_id} className="spread">
        <div><strong>{Number(p.coins).toLocaleString()} Coins + {p.bonus_coins} bonus</strong>
          <code>{p.store} / {p.product_id}</code></div><Status active={p.active}/>
      </article>)}
      {!data.products?.length && <Empty>No Coin packs configured.</Empty>}
    </>}
    {section==="Staff" && <>
      <p>Store managers can activate and pause gifts and banners. Check the public member ID before granting access.</p>
      <form className="filter" onSubmit={e=>{e.preventDefault();if(memberOK)manager(Number(member),true);}}>
        <input inputMode="numeric" placeholder="Public member ID" aria-label="Public member ID" maxLength={15}
          value={member} onChange={e=>setMember(e.target.value.trim())}/>
        <button className="primary" disabled={!memberOK}>Add store manager</button>
      </form>
      {data.managers?.map(n=><article key={n} className="spread">
        <strong>Store manager · #{n}</strong><button onClick={()=>manager(n,false)}>Remove access</button>
      </article>)}
      {!data.managers?.length && <Empty>No store managers assigned.</Empty>}
    </>}
    {section==="History" && <>
      <p>Last 50 recorded changes. Times use this device’s time zone.</p>
      {data.log?.map(row=><article key={row.id}>
        <div className="spread">
          <strong>{row.action.replaceAll("_"," ")} · {row.changes.to ?? row.changes.kind ??
            (row.changes.active === undefined ? "Recorded" : row.changes.active ? "Activated" : "Paused")}</strong>
          <span>{time(row.occurred_at)}</span>
        </div>
        <p dir="auto">{row.reason}</p>
        {row.currency && <strong>{row.amount} {row.currency}</strong>}
        <code>Actor {row.admin_id} · Target {row.target_id}</code>
        {row.target_user_id && <code>Member {row.target_user_id}</code>}
      </article>)}
      {!data.log?.length && <Empty>No changes recorded yet.</Empty>}
    </>}
  </>;
}

function Status({active}:{active:boolean}) {
  return <span className={active?"active":"paused"}>{active?"Active":"Paused"}</span>;
}
createRoot(document.getElementById("root")!).render(<App/>);
