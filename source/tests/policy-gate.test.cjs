const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
test('policy gate blocks entry until successful server acceptance and guards repeated taps',async()=>{
 let finish,requests=0;const calls=[],opened=[];
 const query={select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null})};
 const modules={'react-native':{ActivityIndicator:'Spinner',Linking:{openURL:async url=>opened.push(url)},Pressable:'Check',ScrollView:'Scroll',Text:'Text'},'../services/supabase':{supabase:{from:()=>query,rpc:(name,args)=>{requests++;calls.push([name,args]);return new Promise(r=>finish=r);}}},'./BrandLogo':{BrandLogo:'Logo'},'./ScreenKit':{Button:'Button',Notice:'Notice',useScreenStyles:()=>({})},'../content/legalPolicies.json':require('../src/content/legalPolicies.json')};
 const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/components/PolicyGate.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(m,m.exports,id=>id in modules?modules[id]:require(id));
 let tree;try{
  await act(async()=>{tree=create(React.createElement(m.exports.PolicyGate,{userId:'a',onSignOut:async()=>{},children:React.createElement('App')}));});
  const policies=require('../src/content/legalPolicies.json');
  const links=tree.root.findAllByProps({accessibilityRole:'link'});
  await act(async()=>{for(const link of links) link.props.onPress();});
  assert.deepEqual(opened,[policies.domain+'/terms',policies.privacy.publishedUrl,policies.domain+'/community',policies.domain+'/child-safety']);
  assert.equal(requests,0);
  const accept=()=>tree.root.findAllByType('Button').find(x=>x.props.title==='Accept & continue');
  assert.equal(tree.root.findAllByType('App').length,0);assert.equal(accept().props.disabled,true);
  await act(async()=>tree.root.findAllByType('Check').find(x=>x.props.accessibilityRole==='checkbox').props.onPress());
  await act(async()=>{accept().props.onPress();accept().props.onPress();});assert.equal(requests,1);assert.equal(tree.root.findAllByType('App').length,0);
  await act(async()=>finish({error:new Error('network')}));assert.equal(tree.root.findAllByType('App').length,0);
  await act(async()=>accept().props.onPress());await act(async()=>finish({error:null}));assert.equal(tree.root.findAllByType('App').length,1);
  assert.deepEqual(calls[1],['accept_launch_policies',{p_version:require('../src/content/legalPolicies.json').version,p_adult:true,p_accepted:true}]);
 }finally{if(tree)await act(async()=>tree.unmount());}
});
