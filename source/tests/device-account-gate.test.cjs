const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
function load(file,modules){const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(m,m.exports,id=>id in modules?modules[id]:require(id));return m.exports;}
test('fourth account never mounts the app; stale device checks cannot admit a switched user; retry recovers',async()=>{
 let resolveFirst,attempt=0;
 const {DeviceAccountGate}=load('src/components/DeviceAccountGate.tsx',{'./BrandLogo':{BrandLogo:'BrandLogo'},'react-native':{View:'View',Text:'Text',Pressable:'Button',ActivityIndicator:'Spinner',StyleSheet:{create:s=>s},Linking:{}},'../services/deviceAccounts':{registerDeviceAccount:()=>{attempt++;return attempt===1?new Promise(r=>resolveFirst=r):Promise.resolve({allowed:false});}}});
 let tree;const props={userId:'first',onSignOut:async()=>{},children:React.createElement('App')};
 try{
  await act(()=>{tree=create(React.createElement(DeviceAccountGate,props));});assert.equal(tree.root.findAllByType('App').length,0);
  await act(()=>tree.update(React.createElement(DeviceAccountGate,{...props,userId:'fourth'})));
  await act(()=>resolveFirst({allowed:true}));assert.equal(tree.root.findAllByType('App').length,0);assert.match(JSON.stringify(tree.toJSON()),/Three accounts/);
 }finally{if(tree)await act(()=>tree.unmount());}
});
test('device gate waits for the admitted profile and retries a failed account refresh',async()=>{
 let refreshes=0,finish;
 const {DeviceAccountGate}=load('src/components/DeviceAccountGate.tsx',{'./BrandLogo':{BrandLogo:'BrandLogo'},'react-native':{View:'View',Text:'Text',Pressable:'Button',ActivityIndicator:'Spinner',StyleSheet:{create:s=>s},Linking:{}},'../services/deviceAccounts':{registerDeviceAccount:async()=>({allowed:true})}});
 const onAllowed=async()=>{refreshes++;if(refreshes===1)throw Error('Profile is not ready');await new Promise(done=>finish=done);};
 let tree;try{
  await act(async()=>{tree=create(React.createElement(DeviceAccountGate,{userId:'new',onSignOut:async()=>{},onAllowed,children:React.createElement('App')}));});
  assert.equal(tree.root.findAllByType('App').length,0);assert.match(JSON.stringify(tree.toJSON()),/Profile is not ready/);
  await act(async()=>tree.root.findAllByType('Button').find(x=>x.props.children?.props?.children==='Try again').props.onPress());
  assert.equal(tree.root.findAllByType('App').length,0);
  await act(async()=>finish());assert.equal(tree.root.findAllByType('App').length,1);
 }finally{if(tree)await act(()=>tree.unmount());}
});
test('Google control is visible before consent, activates after consent, and legacy phone routes use Google',async()=>{
 let calls=0;
 const {LoginScreen}=load('src/screens/LoginScreen.tsx',{'../components/BrandLogo':{BrandLogo:'BrandLogo'},'react-native':{View:'View',Text:'Text',Pressable:'Button',ScrollView:'Scroll',Image:'Image',ActivityIndicator:'Spinner',Platform:{OS:'android'},StyleSheet:{create:s=>s}},'expo-linear-gradient':{LinearGradient:'Gradient'},'expo-application':{nativeBuildVersion:'12'},'expo-apple-authentication':{},'../services/appleSignIn':{isAppleSignInAvailable:async()=>false},'../../assets/snugglee-logo.png':1,'../../app.json':require('../app.json'),'lucide-react-native':{Check:'Check',ShieldCheck:'Shield'},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:0,bottom:0})},'../services/signIn':{signInWithGoogle:async()=>{calls++;}}});
 let tree;try{
  await act(async()=>{tree=create(React.createElement(LoginScreen,{navigation:{navigate(){}}}));});
  const google=()=>tree.root.findByProps({accessibilityLabel:'Continue with Google'});assert.ok(google());assert.equal(google().props.disabled,true);
  await act(()=>tree.root.findByProps({accessibilityRole:'checkbox'}).props.onPress());assert.equal(google().props.disabled,false);
  await act(async()=>google().props.onPress());assert.equal(calls,1);
  const alias=load('src/screens/PhoneLoginScreen.tsx',{'./LoginScreen':{LoginScreen}});assert.equal(alias.PhoneLoginScreen,LoginScreen);
 }finally{if(tree)await act(()=>tree.unmount());}
});
