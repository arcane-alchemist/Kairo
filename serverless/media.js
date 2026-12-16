import {ServiceError} from './errors.js';

export function mediaBaseURL(env,requestUrl,{publishing=false}={}) {
 let url;
 try {url=new URL(env.MEDIA_BASE_URL || new URL('/media/',requestUrl));}
 catch {throw new ServiceError('MEDIA_NOT_CONFIGURED','Connect public artwork storage before publishing.','media');}
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 if(url.username||url.password||url.search||url.hash||url.protocol!=='https:'&&!(url.protocol==='http:'&&local&&!publishing)||publishing&&local) {
  throw new ServiceError('MEDIA_NOT_CONFIGURED','Connect public artwork storage before publishing.','media');
 }
 return url.href.replace(/\/?$/,'/');
}
export function metadataKey(uri,env,requestUrl) {
 const base=mediaBaseURL(env,requestUrl);
 const key=uri.startsWith(base)?uri.slice(base.length):uri.match(/\/(metadata\/[a-f0-9]{64}\.json)$/)?.[1];
 return /^metadata\/[a-f0-9]{64}\.json$/.test(key||'')?key:null;
}
export async function verifyPublicMetadata(uri,expected,readJSON) {
 let response;
 const host=new URL(uri).host;
 for(let attempt=0;attempt<2;attempt++) {
  try {response=await fetch(uri,{redirect:'manual',signal:AbortSignal.timeout(8000)});}
  catch {
   if(attempt===0)continue;
   throw new ServiceError('MEDIA_UNREACHABLE',`Artwork is saved, but ${host} could not be reached. Check that MEDIA_BASE_URL points to the public address of the connected artwork bucket.`,'media');
  }
  if(response.ok)break;
  if(attempt===0&&[408,429,500,502,503,504].includes(response.status)){await response.body?.cancel();continue;}
  throw new ServiceError('MEDIA_UNREACHABLE',`The artwork host ${host} returned HTTP ${response.status}. Check MEDIA_BASE_URL and public access for the connected artwork bucket.`,'media');
 }
 let actual;
 try {actual=await readJSON(response);}
 catch {throw new ServiceError('MEDIA_MISMATCH',`The artwork host ${host} did not return readable metadata. Check that MEDIA_BASE_URL serves this bucket's metadata files.`,'media');}
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw new ServiceError('MEDIA_MISMATCH','The public artwork does not match your saved badge. Upload the design again.','media');
}

export function displayMediaURL(value,env,requestUrl) {
 if(!value)return value;
 try {
  const url=new URL(value),site=new URL(env.SITE_ORIGIN||requestUrl);
  if(url.username||url.password||url.search||url.hash)return value;
  if(url.origin===env.LEGACY_MEDIA_ORIGIN && /^\/(art|video)\/[a-f0-9]{64}\.(png|jpg|svg|mp4|webm)$/.test(url.pathname))
   return mediaBaseURL(env,requestUrl)+url.pathname.slice(1);
  const key=url.pathname.match(/^\/media\/((?:art|video)\/[a-f0-9]{64}\.(?:png|jpg|svg|mp4|webm))$/)?.[1];
  if(key&&url.origin===site.origin&&!url.search&&!url.hash)return mediaBaseURL(env,requestUrl)+key;
 }catch{}
 return value;
}

// Check the object wallets will load before freezing its URI on chain.
export async function verifyBadgeImage(image,base,bucket,requestUrl) {
 const key=image.startsWith(base)?image.slice(base.length):'';
 const extension=key.match(/^art\/[a-f0-9]{64}\.(png|jpg|svg)$/)?.[1];
 const type={png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml'}[extension];
 const mismatch=()=>new ServiceError('MEDIA_MISMATCH','Badge artwork is missing or has the wrong image type. Upload the design again.','media');
 if(!type)throw mismatch();
 const object=await bucket.head(key);
 if(!object?.size||object.httpMetadata?.contentType!==type)throw mismatch();
 if(new URL(base).origin===requestUrl.origin)return;
 let response;
 try {
  response=await fetch(image,{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(8000)});
 }catch{
  throw new ServiceError('MEDIA_UNREACHABLE','Unable to check the public badge image. Retry before publishing.','media');
 }
 if(!response.ok||response.headers.get('content-type')?.split(';')[0]!==type||response.headers.get('content-length')==='0')throw mismatch();
}
