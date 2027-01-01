import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleGenerateRequest } from '../_shared/generation-service.ts';
import { corsHeaders, json, optionsResponse } from '../_shared/http.ts';
import { mockProvider, ProviderError, type ImageProvider } from '../_shared/provider.ts';
import {
  SupabaseGenerationRepository,
  SupabaseImageStorage,
} from '../_shared/supabase-repository.ts';
import { shouldInjectTestFailure, TEST_FAILURE_HEADER } from '../_shared/test-failure.ts';

const ORIGINS = Deno.env.get('APP_ORIGINS') ?? 'http://127.0.0.1:4173';

const injectedFailureProvider: ImageProvider = {
  mode: 'mock',
  async generate() {
    throw new ProviderError('TEST_FAILURE', false);
  },
};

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

    const serviceClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const providerMode = Deno.env.get('IMAGE_PROVIDER') ?? 'mock';
    if (providerMode !== 'mock') {
      return json({ code: 'PROVIDER_NOT_CONFIGURED' }, 503, cors);
    }

    const body = await request.json();
    const injectTestFailure = shouldInjectTestFailure(
      Deno.env.get('ALLOW_TEST_FAILURE'),
      request.headers.get(TEST_FAILURE_HEADER),
    );
    const response = await handleGenerateRequest(body, authData.user.id, {
      repo: new SupabaseGenerationRepository(serviceClient),
      storage: new SupabaseImageStorage(
        serviceClient,
        Deno.env.get('PUBLIC_SUPABASE_URL') ?? url,
      ),
      providers: {
        mock: injectTestFailure ? injectedFailureProvider : mockProvider,
        live: null,
      },
      sleep: (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
    return json(response.body, response.status, cors);
  } catch {
    console.error('generate-image failed');
    return json({ code: 'INTERNAL_ERROR' }, 500, cors);
  }
});
