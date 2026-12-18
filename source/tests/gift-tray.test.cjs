const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
function component(){const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/components/GiftTray.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 class Value{setValue(){} interpolate(){return 1;}}
 new Function('module','exports','require',code)(m,m.exports,id=>{
  if(id==='react-native')return{AccessibilityInfo:{isReduceMotionEnabled:async()=>false,addEventListener:()=>({remove(){}})},ActivityIndicator:'ActivityIndicator',Animated:{Value,View:'AnimatedView',timing:()=>({start(){},stop(){}})},Easing:{linear:x=>x},FlatList:p=>React.createElement('FlatList',p,p.ListHeaderComponent,p.data.length?p.data.map(item=>React.cloneElement(p.renderItem({item}),{key:item.id})):p.ListEmptyComponent),Modal:'Modal',Pressable:'Pressable',ScrollView:'ScrollView',StyleSheet:{create:x=>x,absoluteFill:{}},Text:'Text',View:'View',useWindowDimensions:()=>({width:390,height:844})};
  if(id==='react-native-safe-area-context')return{useSafeAreaInsets:()=>({bottom:24,top:24})};
  if(id==='lucide-react-native')return new Proxy({},{get:(_,key)=>String(key)});
  if(id==='./SnuggleeCoin')return {SnuggleeCoin:()=>null};
  if(id==='./GiftBloom')return{GiftBloom:'GiftBloom'};
  if(id==='./GiftArtwork')return{GiftArtwork:'Artwork',resolveGiftArt:x=>x,GIFT_COLORS:{rose:'#f88'}};
  return require(id);
 });return m.exports.GiftTray;}
const gift={id:'rose',sku:'rose',name:'Velvet Rose',artwork_key:'rose',coin_price:9,diamond_yield:3,rarity:'common'};
function props(extra={}){return{visible:true,catalog:[gift],loading:false,error:'',recipients:[{id:'a',name:'Maya'},{id:'b',name:'Arjun'}],initialRecipient:'a',balance:1000,official:false,enabled:true,onClose(){},onRetry(){},onRecharge(){},onSend:async()=>{},...extra};}
const button=(tree,match)=>tree.root.findAllByType('Pressable').find(n=>String(n.props.accessibilityLabel||'').includes(match));
test('selecting or previewing a gift never purchases; send uses the selected recipient and quantity',async()=>{const C=component(),calls=[];let tree;try{
 await act(async()=>{tree=create(React.createElement(C,props({onSend:async(...args)=>calls.push(args)})));});
 assert.equal(button(tree,'Select a gift first').props.disabled,true);
 await act(async()=>button(tree,'Select gift.').props.onPress());assert.equal(calls.length,0);
 await act(async()=>button(tree,'Preview Velvet Rose').props.onPress());assert.equal(calls.length,0);
 await act(async()=>button(tree,'Quantity 10').props.onPress());
 assert.ok(button(tree,'for 90 coins'));
 await act(async()=>button(tree,'for 90 coins').props.onPress());
 assert.equal(calls.length,1);assert.deepEqual(calls[0],[gift,'a',10]);
 }finally{if(tree)await act(async()=>tree.unmount());}});
test('insufficient funds, paused gifting and missing recipients prevent sending',async()=>{const C=component();let tree;try{
 await act(async()=>{tree=create(React.createElement(C,props({balance:8})));});await act(async()=>button(tree,'Select gift.').props.onPress());assert.equal(button(tree,'Send 1 Velvet Rose').props.disabled,true);
 await act(async()=>tree.update(React.createElement(C,props({enabled:false}))));assert.equal(button(tree,'Send 1 Velvet Rose').props.disabled,true);
 await act(async()=>tree.update(React.createElement(C,props({recipients:[]}))));assert.equal(button(tree,'Send 1 Velvet Rose').props.disabled,true);
 }finally{if(tree)await act(async()=>tree.unmount());}});
test('double taps make one request and preserve the picker after a failed send',async()=>{const C=component();let tree,reject,requests=0;try{
 await act(async()=>{tree=create(React.createElement(C,props({onSend:()=>{requests++;return new Promise((_,r)=>reject=r);}})));});await act(async()=>button(tree,'Select gift.').props.onPress());
 await act(async()=>{const tap=button(tree,'Send 1 Velvet Rose').props.onPress;tap();tap();});assert.equal(requests,1);
 await act(async()=>reject(Error('Network unavailable')));
 assert.ok(tree.root.findAllByType('Text').some(n=>n.props.children==='Network unavailable'));assert.equal(button(tree,'Send 1 Velvet Rose').props.disabled,false);
 }finally{if(tree)await act(async()=>tree.unmount());}});
test('crystal tab uses crystal balance and exact currency, never the coin balance',async()=>{const C=component(),crystal={...gift,id:'crystal',name:'Crystal Rose',coin_price:0,crystal_price:20,diamond_yield:0};let tree;try{
 await act(async()=>{tree=create(React.createElement(C,props({catalog:[gift,crystal],balance:10000,crystalBalance:19})));});
 await act(async()=>button(tree,'Crystal gifts').props.onPress());
 await act(async()=>button(tree,'Crystal Rose, 20 crystals').props.onPress());
 assert.equal(button(tree,'for 20 crystals').props.disabled,true);
 await act(async()=>tree.update(React.createElement(C,props({catalog:[gift,crystal],balance:0,crystalBalance:200}))));
 assert.equal(button(tree,'for 20 crystals').props.disabled,false);
 await act(async()=>button(tree,'Quantity 10').props.onPress());assert.equal(button(tree,'for 200 crystals').props.disabled,false);
 await act(async()=>button(tree,'Coin gifts').props.onPress());assert.equal(button(tree,'Select a gift first').props.disabled,true);
 }finally{if(tree)await act(async()=>tree.unmount());}});
test('Moment gifting only offers quantity one, matching the atomic server endpoint',async()=>{const C=component();let tree;try{
 await act(async()=>{tree=create(React.createElement(C,props({singleGift:true})));});
 assert.ok(button(tree,'Quantity 1'));assert.equal(button(tree,'Quantity 10'),undefined);assert.equal(button(tree,'Quantity 99'),undefined);
 }finally{if(tree)await act(async()=>tree.unmount());}});
test('a pending gift freezes currency, category, preview and dismissal until the server finishes',async()=>{const C=component();let tree,finish,closed=0;try{
 await act(async()=>{tree=create(React.createElement(C,props({onClose:()=>closed++,onSend:()=>new Promise(resolve=>finish=resolve)})));});await act(()=>button(tree,'Select gift.').props.onPress());await act(()=>button(tree,'Send 1 Velvet Rose').props.onPress());
 assert.equal(button(tree,'Coin gifts').props.disabled,true);assert.equal(button(tree,'Love gift collection').props.disabled,true);assert.equal(button(tree,'Preview Velvet Rose').props.disabled,true);await act(()=>button(tree,'Close gifts').props.onPress());assert.equal(closed,0);
 await act(async()=>finish());assert.equal(button(tree,'Coin gifts').props.disabled,false);
 }finally{if(tree)await act(()=>tree.unmount());}});
test('a late send result does not attach a notice to a reopened gift picker',async()=>{const C=component();let tree,finish;const base=props({onSend:()=>new Promise(resolve=>finish=resolve)});try{
 await act(async()=>{tree=create(React.createElement(C,base));});await act(()=>button(tree,'Select gift.').props.onPress());await act(()=>button(tree,'Send 1 Velvet Rose').props.onPress());await act(()=>tree.update(React.createElement(C,{...base,visible:false})));await act(()=>tree.update(React.createElement(C,{...base,visible:true,initialRecipient:'b'})));await act(async()=>finish());
 assert.ok(button(tree,'to Arjun'));assert.equal(tree.root.findAllByType('Text').some(n=>String(n.props.children).includes('×1 sent')),false);
 }finally{if(tree)await act(()=>tree.unmount());}});
test('malformed prices, catalogue loading and hidden sheets cannot submit gifts',async()=>{const C=component();let tree,calls=0;try{
 const bad={...gift,coin_price:-9};await act(async()=>{tree=create(React.createElement(C,props({catalog:[bad],onSend:async()=>calls++})));});await act(()=>button(tree,'Select gift.').props.onPress());assert.equal(button(tree,'Send 1 Velvet Rose').props.disabled,true);
 await act(()=>tree.update(React.createElement(C,props({loading:true,onSend:async()=>calls++}))));assert.equal(button(tree,'Send 1 Velvet Rose').props.disabled,true);
 await act(()=>tree.update(React.createElement(C,props({visible:false,onSend:async()=>calls++}))));await act(async()=>button(tree,'Send 1 Velvet Rose').props.onPress());assert.equal(calls,0);
 }finally{if(tree)await act(()=>tree.unmount());}});
test('switching a reusable tray to Moment gifting enforces one even after quantity ten',async()=>{const C=component(),calls=[];let tree;try{
 const base=props({onSend:async(...args)=>calls.push(args)});await act(async()=>{tree=create(React.createElement(C,base));});await act(()=>button(tree,'Select gift.').props.onPress());await act(()=>button(tree,'Quantity 10').props.onPress());await act(()=>tree.update(React.createElement(C,{...base,singleGift:true})));await act(async()=>button(tree,'Send 1 Velvet Rose').props.onPress());assert.equal(calls[0][2],1);
 }finally{if(tree)await act(()=>tree.unmount());}});
test('a requested recipient is retained when the audience list arrives after opening',async()=>{const C=component();let tree;try{
 await act(async()=>{tree=create(React.createElement(C,props({initialRecipient:'b',recipients:[]})));});await act(()=>tree.update(React.createElement(C,props({initialRecipient:'b'}))));await act(()=>button(tree,'Select gift.').props.onPress());assert.ok(button(tree,'to Arjun for'));
 }finally{if(tree)await act(()=>tree.unmount());}});
