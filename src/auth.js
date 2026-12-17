import { supabase, supabaseConfigured } from './supabase.js';

export { supabaseConfigured };
import { flushCloudState, hydrateUploads, setUserScope, state } from './library.js';

export const authState = {
  configured: supabaseConfigured,
  user: null,
  role: 'listener',
  profile: null,
};

let activeUserId = null;
let sessionInitialized = false;
let sessionSubscription = null;

async function applySession(session) {
  const user = session?.user || null;
  if (sessionInitialized && activeUserId === (user?.id || null)) return;
  sessionInitialized = true;
  activeUserId = user?.id || null;
  authState.user = user;
  authState.role = 'listener';
  authState.profile = null;

  if (user && supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .select('display_name, role')
      .eq('id', user.id)
      .maybeSingle();
    if (error) console.warn('Could not load the account profile.', error);
    authState.profile = data || null;
    authState.role = data?.role || 'listener';
  }

  await setUserScope(user?.id || null);
  const missingUploads = await hydrateUploads();
  if (user) {
    state.profile.name = authState.profile?.display_name || user.user_metadata?.display_name || user.email || 'Listener';
    state.profile.email = user.email || '';
  }
  document.dispatchEvent(new CustomEvent('auth-changed', { detail: { ...authState, missingUploads } }));
}

export async function initAuth() {
  if (!supabase) {
    await applySession(null);
    return () => {};
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  await applySession(data.session);
  const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => applySession(session).catch((err) => {
      console.error('Could not switch account data.', err);
    }), 0);
  });
  sessionSubscription = subscription.subscription;
  return () => sessionSubscription?.unsubscribe();
}

export async function signUp(email, password, displayName) {
  if (!supabase) throw new Error('Authentication is not configured.');
  return supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName.trim() } },
  });
}

export async function signIn(email, password) {
  if (!supabase) throw new Error('Authentication is not configured.');
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signOut() {
  if (!supabase) throw new Error('Authentication is not configured.');
  try {
    await flushCloudState();
  } catch (error) {
    console.warn('Could not sync the library before sign out.', error);
    document.dispatchEvent(new CustomEvent('cloud-sync-error'));
  }
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function sendPasswordReset(email) {
  if (!supabase) throw new Error('Authentication is not configured.');
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
  if (error) throw error;
}

export async function updateAccountProfile(displayName) {
  if (!supabase || !authState.user) throw new Error('Sign in before updating your account profile.');
  const name = displayName.trim();
  const { error } = await supabase.from('profiles').update({ display_name: name }).eq('id', authState.user.id);
  if (error) throw error;
  authState.profile = { ...authState.profile, display_name: name };
  state.profile.name = name;
}
