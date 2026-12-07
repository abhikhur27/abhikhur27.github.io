import {createPublicHandler,postgrestRpc} from './handler.mjs';
// The platform's existing server credential is consumed only inside this runtime.
// No key, raw address, token, request body or raw exception is logged/returned.
const serverKey=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const projectUrl=Deno.env.get('SUPABASE_URL')||'';
const handler=createPublicHandler({serverKey,rpc:postgrestRpc(projectUrl,serverKey)});
Deno.serve(handler);
