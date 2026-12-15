import {createHandler} from './handler.mjs';
const secrets=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');
Deno.serve(createHandler({projectUrl:Deno.env.get('SUPABASE_URL'),secretKey:secrets.default}));
