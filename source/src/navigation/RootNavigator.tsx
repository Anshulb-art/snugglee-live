import {ModerationCenterScreen} from '../screens/ModerationCenterScreen';
import {RoomLinkResume} from '../components/RoomDeepLinks';
import {SharedRoomScreen} from '../screens/SharedRoomScreen';
import {SocialListScreen} from '../screens/SocialListScreen';
import {StaffHelpScreen} from '../screens/StaffHelpScreen';
import {MemberProfileScreen} from '../screens/MemberProfileScreen';
import {PolicyGate} from '../components/PolicyGate';
import { BrandLogo } from '../components/BrandLogo';
import {DeviceAccountGate} from '../components/DeviceAccountGate';
import { JoinRoomScreen } from '../screens/JoinRoomScreen';
import React, {useCallback} from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoginScreen } from '../screens/LoginScreen';
import { PhoneLoginScreen } from '../screens/PhoneLoginScreen';
import { OTPScreen } from '../screens/OTPScreen';
import { SetupProfileScreen } from '../screens/SetupProfileScreen';
import { AgeGateScreen } from '../screens/AgeGateScreen';
import { MainTabs } from './MainTabs';
import { SupportScreen } from '../screens/SupportScreen';
import { SafetyScreen } from '../screens/SafetyScreen';
import { PayoutScreen } from '../screens/PayoutScreen';
import { DeleteAccountScreen } from '../screens/DeleteAccountScreen';
import {PushObserver} from '../components/PushObserver';
import {useAccountStatus} from '../hooks/useAccountStatus';
import {RestrictedAccountScreen} from '../screens/RestrictedAccountScreen';
import { LiveRoomScreen as RoomScreen } from '../room/LiveRoomScreen';
import {RoomMiniPlayer} from '../room/RoomMiniPlayer';
import { WalletScreen } from '../screens/WalletScreen';
import { GamesScreen } from '../screens/GamesScreen';
import type { GameKey } from '../gaming/catalog';
import { AdminScreen } from '../screens/AdminScreen';
import { AdminAccountScreen } from '../screens/AdminAccountScreen';
import { CosmeticsScreen } from '../screens/CosmeticsScreen';
import { EditProfileScreen } from '../screens/EditProfileScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { MomentsScreen } from '../screens/MomentsScreen';
import { CrystalCenterScreen } from '../screens/CrystalCenterScreen';
import { BadgesScreen } from '../screens/BadgesScreen';
import { GiftsReceivedScreen } from '../screens/GiftsReceivedScreen';
import { TopGiftersScreen } from '../screens/TopGiftersScreen';
import { VIPScreen } from '../screens/VIPScreen';
import { AristocracyScreen } from '../screens/AristocracyScreen';
import { AchievementsScreen } from '../screens/AchievementsScreen';
import { RankingsScreen } from '../screens/RankingsScreen';
import { ConversationScreen } from '../screens/ConversationScreen';
import { NewMessageScreen } from '../screens/NewMessageScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { EventsScreen } from '../screens/EventsScreen';
import { ReferralScreen } from '../screens/ReferralScreen';
import { StaffAwardScreen } from '../screens/StaffAwardScreen';
import { OwnerAwardScreen } from '../screens/OwnerAwardScreen';
import { OwnerIdentityScreen } from '../screens/OwnerIdentityScreen';
import { AnalyticsScreen } from '../screens/AnalyticsScreen';
import { VerificationScreen } from '../screens/VerificationScreen';
import { CreateRoomScreen } from '../screens/CreateRoomScreen';
import { CommunityGuidelinesScreen, PrivacyScreen, TermsScreen } from '../screens/LegalScreens';
import { HelpCenterScreen } from '../screens/HelpCenterScreen';
import { RechargeScreen } from '../screens/RechargeScreen';
import { ProgressionScreen } from '../screens/ProgressionScreen';
import { TransactionsScreen } from '../screens/TransactionsScreen';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/tokens';
import {PresenceHeartbeat} from '../components/PresenceHeartbeat';

export type RootStackParamList = {
  Login: undefined;
  PhoneLogin: undefined;
  OTP: { phone: string };
  SetupProfile: undefined;
  AgeGate: undefined;
  Main: undefined;
  SharedRoom: { publicId: string; openKey?: string };
  Room: { roomId: string; shareOpenKey?: string; resetBackground?: boolean; game?: import("../gaming/catalog").GameKey };
  Wallet: undefined;
  Games: { game?: GameKey } | undefined;
  ModerationCenter: {roomId?:string}|undefined;
  Admin: undefined;
  AdminAccount: {userId: string};
  Cosmetics: { showEntrances?: boolean } | undefined;
  EditProfile: undefined;
  Settings: undefined;
  Moments: undefined;
  CrystalCenter: undefined;
  Badges: undefined;
  GiftsReceived: undefined;
  TopGifters: { userId?: string } | undefined;
  VIP: undefined;
  Aristocracy: undefined;
  Achievements: undefined;
  Rankings: undefined;
  Conversation: { conversationId: string; title: string; peerId?: string };
  SocialList: {kind:'followers'|'following'|'friends'|'visitors'};
  MemberProfile: {userId:string};
  NewMessage: undefined;
  Notifications: undefined;
  Events: undefined;
  Referral: undefined;
  Analytics: undefined;
  StaffHelp: {userId:string};
  StaffAward: {userId:string};
  OwnerAward: {userId:string};
  OwnerIdentity: {userId:string};
  Verification: undefined;
  CreateRoom: { game?: GameKey; initialScene?: "pavilion" | "peachfm" | "slipstream" } | undefined;
  JoinRoom: undefined;
  Terms: undefined;
  Privacy: undefined;
  CommunityGuidelines: undefined;
  HelpCenter: undefined;
  Recharge: undefined;
  Progression: undefined;
  Transactions: { currency?: 'coins'|'diamonds'|'crystals' } | undefined;
  Support: undefined;
  Safety: {userId?:string;roomId?:string;momentId?:string;messageId?:string};
  Payout: undefined;
  DeleteAccount: undefined;
  RestrictedAccount: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

// Only the active fixed-dark destination should override the app's status bar.
// Keeping the override mounted after pushing another screen obscures its clock.
function DarkCollectionBar() {
  return useIsFocused() ? <StatusBar barStyle="light-content" /> : null;
}
function collectionLayout({ children }: { children: React.ReactNode }) {
  return <><DarkCollectionBar />{children}</>;
}

export function RootNavigator() {
  const { loading, session, profile, signOut, refreshAccount } = useAuth();
  const accountState=useAccountStatus(session?.user.id);
  const refreshDeviceProfile=useCallback(()=>refreshAccount({requireProfile:true,expectedUserId:session?.user.id}),[refreshAccount,session?.user.id]);
  if (loading || accountState.status === "checking") return <View style={styles.loading}><BrandLogo height={168} style={{marginBottom:28}}/><ActivityIndicator color={colors.primary2} size="large" /></View>;

  if (!session) {
    return <Stack.Navigator screenOptions={{ headerShown:false, animation:'fade_from_bottom' }}>
      <Stack.Screen name="Login" component={LoginScreen}/>
      <Stack.Screen name="PhoneLogin" component={PhoneLoginScreen} options={{ animation:'slide_from_right' }}/>
      <Stack.Screen name="OTP" component={OTPScreen} options={{ animation:'slide_from_right' }}/>
      <Stack.Screen name="Terms" component={TermsScreen}/>
      <Stack.Screen name="Privacy" component={PrivacyScreen}/>
      <Stack.Screen name="CommunityGuidelines" component={CommunityGuidelinesScreen}/>
      <Stack.Screen name="HelpCenter" component={HelpCenterScreen}/>
    </Stack.Navigator>;
  }

  if(session&&accountState.status!=='active'){
    return <Stack.Navigator key={session.user.id} screenOptions={{headerShown:false}}>
      <Stack.Screen name="RestrictedAccount">
        {() => <RestrictedAccountScreen account={accountState} />}
      </Stack.Screen>
      <Stack.Screen name="Support" component={SupportScreen}/>
      <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen}/>
    </Stack.Navigator>;
  }
  if (profile && !profile.age_confirmed) {
    return <Stack.Navigator screenOptions={{ headerShown:false }}>
      <Stack.Screen name="AgeGate" component={AgeGateScreen}/>
    </Stack.Navigator>;
  }
  if (!profile?.onboarding_completed) {
    return <DeviceAccountGate key={session.user.id} userId={session.user.id} onSignOut={signOut} onAllowed={refreshDeviceProfile}><PolicyGate key={session.user.id} userId={session.user.id} onSignOut={signOut}><Stack.Navigator screenOptions={{ headerShown:false }}>
      <Stack.Screen name="SetupProfile" component={SetupProfileScreen}/>
      <Stack.Screen name="Terms" component={TermsScreen}/>
      <Stack.Screen name="Privacy" component={PrivacyScreen}/>
      <Stack.Screen name="CommunityGuidelines" component={CommunityGuidelinesScreen}/>
      <Stack.Screen name="HelpCenter" component={HelpCenterScreen}/>
    </Stack.Navigator></PolicyGate></DeviceAccountGate>;
  }

  return <DeviceAccountGate key={session.user.id} userId={session.user.id} onSignOut={signOut} onAllowed={refreshDeviceProfile}><PolicyGate key={session.user.id} userId={session.user.id} onSignOut={signOut}>
    {/* The player has its own row below the navigator. Measure the stack's safe
        area in its reduced viewport so tabs don't reserve the system bar twice. */}
    <SafeAreaProvider>
    <Stack.Navigator initialRouteName="Main" screenOptions={{ headerShown:false, animation:'fade_from_bottom' }}>
    <Stack.Screen name="Main" component={MainWithNotifications}/>
    <Stack.Screen name="SocialList" component={SocialListScreen}/><Stack.Screen name="MemberProfile" component={MemberProfileScreen}/>
    <Stack.Screen name="Support" component={SupportScreen}/>
    <Stack.Screen name="Safety" component={SafetyScreen}/>
    <Stack.Screen name="JoinRoom" component={JoinRoomScreen}/>
    <Stack.Screen name="Payout" component={PayoutScreen}/>
    <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen}/>
    <Stack.Screen name="SharedRoom" component={SharedRoomScreen}/><Stack.Screen name="Room" component={RoomScreen} options={{ animation:'slide_from_bottom' }}/>
    <Stack.Screen name="Wallet" component={WalletScreen}/>
    <Stack.Screen name="Games" component={GamesScreen}/>
    <Stack.Screen name="Admin" component={AdminScreen}/><Stack.Screen name="ModerationCenter" component={ModerationCenterScreen}/>
    <Stack.Screen name="AdminAccount" component={AdminAccountScreen}/>
    <Stack.Screen name="Cosmetics" layout={collectionLayout} component={CosmeticsScreen}/>
    <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Settings" component={SettingsScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Moments" component={MomentsScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="CrystalCenter" component={CrystalCenterScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Badges" layout={collectionLayout} component={BadgesScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="GiftsReceived" component={GiftsReceivedScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="TopGifters" component={TopGiftersScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="VIP" layout={collectionLayout} component={VIPScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Aristocracy" layout={collectionLayout} component={AristocracyScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Achievements" component={AchievementsScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Rankings" component={RankingsScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Conversation" component={ConversationScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="NewMessage" component={NewMessageScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Events" component={EventsScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Referral" component={ReferralScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="StaffHelp" component={StaffHelpScreen}/><Stack.Screen name="StaffAward" component={StaffAwardScreen}/>
    <Stack.Screen name="OwnerAward" component={OwnerAwardScreen}/>
    <Stack.Screen name="OwnerIdentity" component={OwnerIdentityScreen}/>
    <Stack.Screen name="Analytics" component={AnalyticsScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Verification" component={VerificationScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="CreateRoom" component={CreateRoomScreen} options={{ animation:'slide_from_bottom' }}/>
    <Stack.Screen name="Terms" component={TermsScreen}/>
    <Stack.Screen name="Privacy" component={PrivacyScreen}/>
    <Stack.Screen name="CommunityGuidelines" component={CommunityGuidelinesScreen}/>
    <Stack.Screen name="HelpCenter" component={HelpCenterScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Recharge" component={RechargeScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Progression" component={ProgressionScreen} options={{ animation:'slide_from_right' }}/>
    <Stack.Screen name="Transactions" component={TransactionsScreen} options={{ animation:'slide_from_right' }}/>
  </Stack.Navigator>
    </SafeAreaProvider>
    <RoomLinkResume/>
    <RoomMiniPlayer/>
  </PolicyGate></DeviceAccountGate>;
}

const styles = StyleSheet.create({ loading:{ flex:1, backgroundColor:colors.bg, alignItems:'center', justifyContent:'center' } });
function MainWithNotifications(){return <><PushObserver/><PresenceHeartbeat/><MainTabs/></>;}
