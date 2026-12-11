import { supabase } from './supabase';

// Android autolinks this native dependency. iOS retains the browser PKCE flow.
export async function signInWithDeviceGoogle(webClientId: string): Promise<void> {
  const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } =
    await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId, offlineAccess: false });
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Clear only the SDK's previous selection so shared-device users can choose.
    // This does not remove a Google account from the phone or revoke its access.
    await GoogleSignin.signOut();
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return; // User dismissed the picker.
    const token = response.data.idToken;
    if (!token) throw new Error('Google could not verify this sign-in. Please try again.');
    const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'google', token });
    if (error || !data.session)
      throw new Error('Google sign-in could not finish. Please try again or use browser sign-in.');
    // Supabase resolves the existing Google identity; never assign roles here.
    // The existing policy, onboarding and device-account gates handle the session.
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) return;
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE)
        throw new Error('Update Google Play services, or use browser sign-in below.');
      if (error.code === statusCodes.IN_PROGRESS)
        throw new Error('Google sign-in is already open. Please finish that step.');
      if (error.code === '10' || error.code === 'DEVELOPER_ERROR')
        throw new Error('Google device sign-in needs an app configuration update. Use browser sign-in below.');
    }
    throw error;
  }
}
