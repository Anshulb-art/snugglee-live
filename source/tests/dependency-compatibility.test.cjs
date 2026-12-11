const{test}=require('node:test'),assert=require('node:assert/strict');
const{spawnSync}=require('node:child_process');
test('patched decoder preserves navigation query round trips and handles malformed input promptly',()=>{
 const query=require('query-string');
 const parameters={name:'प्रिया ♥',room:'abc',empty:''};
 assert.deepEqual({...query.parse(query.stringify(parameters))},parameters);
 const result=spawnSync(process.execPath,['-e',"const q=require('query-string');const s='%C0%AF%FF'.repeat(4000);q.parse('value='+s);"],{cwd:require('node:path').join(__dirname,'..'),timeout:5000});
 assert.equal(result.error,undefined);assert.equal(result.status,0,String(result.stderr));
});
test('patched UUID package retains the Xcode project identifier API',()=>{
 const project=require('xcode').project(require('node:path').join(__dirname,'fixtures/empty-xcode.pbxproj'));
 project.parseSync();
 assert.match(project.generateUuid(),/^[A-F0-9]{24}$/);
});
