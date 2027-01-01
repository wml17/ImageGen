import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json, optionsResponse } from '../_shared/http.ts';
import { canSignGenerationUrl } from '../_shared/sign-url-policy.ts';
import { toPublicSignedUrl } from '../_shared/public-url.ts';

const ORIGINS = Deno.env.get('APP_ORIGINS') ?? 'http://127.0.0.1:4173';

Deno.serve(async (request) => {
  const cors = corsHeaders(request, ORIGINS);
  if (request.method === 'OPTIONS') {
    return optionsResponse(request, ORIGINS);
  }
  if (request.method !== 'POST') {
    return json({ code: 'METHOD_NOT_ALLOWED' }, 405, cors);
  }

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return json({ code: 'UNAUTHENTICATED' }, 401, cors);
    }
    const token = authHeader.slice('Bearer '.length);
    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) {
      return json({ code: 'UNAUTHENTICATED' }, 401, cors);
    }

    const body: unknown = await request.json();
    if (typeof body !== 'object' || body === null) {
      return json({ code: 'VALIDATION_ERROR' }, 400, cors);
    }
    const generationId = (body as Record<string, unknown>).generationId;
    const download = (body as Record<string, unknown>).download === true;
    if (typeof generationId !== 'string' || generationId === '') {
      return json({ code: 'VALIDATION_ERROR' }, 400, cors);
    }

    const { data: generation, error: rowError } = await userClient
      .from('generations')
      .select('id, user_id, status, result_path')
      .eq('id', generationId)
      .single();
    if (rowError || !generation) {
      return json({ code: 'NOT_FOUND' }, 404, cors);
    }
    const decision = canSignGenerationUrl(
      {
        userId: generation.user_id,
        status: generation.status,
        resultPath: generation.result_path,
      },
      authData.user.id,
    );
    if (!decision.allowed) {
      return json({ code: 'NOT_FOUND' }, 404, cors);
    }

    const serviceClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await serviceClient.storage
      .from('generations')
      .createSignedUrl(generation.result_path, 600, { download });
    if (error || !data?.signedUrl) {
      throw new Error('SIGN_FAILED');
    }
    const publicUrl = toPublicSignedUrl(
      data.signedUrl,
      Deno.env.get('PUBLIC_SUPABASE_URL') ?? url,
    );
    return json({ url: publicUrl, expiresIn: 600 }, 200, cors);
  } catch {
    console.error('sign-image-url failed');
    return json({ code: 'INTERNAL_ERROR' }, 500, cors);
  }
});
