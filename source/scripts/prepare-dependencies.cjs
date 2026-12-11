// Keep upstream decode-uri-component 0.5.0's security fix and ESM entry unchanged.
// query-string 7 (used by React Navigation) requires a CommonJS function.
const fs=require('node:fs'),path=require('node:path');
const query= require.resolve('query-string');
const sourcePath=require.resolve('decode-uri-component',{paths:[path.dirname(query)]});
const directory=path.dirname(sourcePath),packagePath=path.join(directory,'package.json');
const metadata=JSON.parse(fs.readFileSync(packagePath,'utf8'));
if(metadata.version!=='0.5.0')throw new Error('Review the decoder compatibility adapter before changing its pinned version.');
const source=fs.readFileSync(path.join(directory,'index.js'),'utf8');
const declaration='export default function decodeUriComponent';
if(source.split(declaration).length!==2)throw new Error('Unexpected upstream decoder export. Installation stopped.');
fs.writeFileSync(path.join(directory,'index.cjs'),source.replace(declaration,'module.exports = function decodeUriComponent'));
metadata.exports={types:'./index.d.ts',require:'./index.cjs',default:'./index.js'};
fs.writeFileSync(packagePath,JSON.stringify(metadata,null,2)+'\n');
console.log('Prepared CommonJS entry for the patched URI decoder.');
