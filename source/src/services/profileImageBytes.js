// Decode the picker's inline bytes; Android file:// fetch is not required.
exports.profileImageBytes = function profileImageBytes(base64, kind) {
  if (kind !== 'avatar' && kind !== 'cover') throw new Error('Unknown image type.');
  const limit = (kind === 'avatar' ? 5 : 8) * 1024 * 1024;
  if (typeof base64 !== 'string' || !base64.length) throw new Error('The photo could not be read. Please select it again.');
  const value = base64.replace(/\s/g, '');
  if (value.length > Math.ceil(limit / 3) * 4) throw new Error(`Choose a photo under ${kind === 'avatar' ? 5 : 8} MB.`);
  if (value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error('The selected photo has invalid image data.');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array(value.length / 4 * 3 - padding);
  for (let i=0, j=0; i<value.length; i+=4) {
    const bits = (alphabet.indexOf(value[i]) << 18) | (alphabet.indexOf(value[i+1]) << 12) | ((alphabet.indexOf(value[i+2]) & 63) << 6) | (alphabet.indexOf(value[i+3]) & 63);
    if (j<bytes.length) bytes[j++]=(bits>>16)&255;
    if (j<bytes.length) bytes[j++]=(bits>>8)&255;
    if (j<bytes.length) bytes[j++]=bits&255;
  }
  if (bytes.length > limit) throw new Error('The selected photo is too large.');
  let ext;
  if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255) ext='jpg';
  else if ([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)) ext='png';
  else if (bytes.length>=12 && String.fromCharCode(...bytes.subarray(0,4))==='RIFF' && String.fromCharCode(...bytes.subarray(8,12))==='WEBP') ext='webp';
  else throw new Error('Please select a JPG, PNG or WebP photo.');
  return { data: bytes.buffer, ext, contentType: ext==='jpg' ? 'image/jpeg' : `image/${ext}` };
};
