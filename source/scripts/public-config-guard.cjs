function validatePublicConfig(env){
 for(const [name,value]of Object.entries(env)){
  if(!name.startsWith('EXPO_PUBLIC_')||!value)continue;
  if(/SECRET|PASSWORD|PRIVATE_KEY|SERVICE_ROLE|CERTIFICATE/i.test(name)||/sb_secret_|GOCSPX-|sk-proj-|BEGIN (?:RSA )?PRIVATE KEY|bk_us1_/.test(value))throw Error('Unsafe public build configuration: '+name+'. Use a public identifier; keep privileged credentials on the server.');
  if(value.startsWith('eyJ')){try{const claims=JSON.parse(Buffer.from(value.split('.')[1],'base64url').toString());if(claims.role==='service_role')throw Error('service_role');}catch(e){if(e.message==='service_role')throw Error('Privileged JWT in public build configuration: '+name);}}
 }
}
module.exports={validatePublicConfig};
