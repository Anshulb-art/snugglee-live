import {LiveRoomProvider} from './src/room/LiveRoomProvider';
import {RoomLinkListener} from './src/components/RoomDeepLinks';
import {AutomaticUpdates} from './src/components/AutomaticUpdates';
import 'react-native-gesture-handler';
import {NavigationContainer,DefaultTheme} from '@react-navigation/native';
import {RootNavigator} from './src/navigation/RootNavigator';
import {clean} from './src/theme/clean';
import {AuthProvider, useAuth} from './src/context/AuthContext';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {AppErrorBoundary} from './src/components/AppErrorBoundary';
import {PhotoViewerProvider} from './src/components/PhotoLightbox';
const theme={...DefaultTheme,colors:{...DefaultTheme.colors,primary:clean.purple,background:clean.bg,card:clean.card,text:clean.text,border:clean.line,notification:clean.pink}};
function AccountContent() {
  const {session} = useAuth();
  return <PhotoViewerProvider identityKey={session?.user.id ?? 'signed-out'}>
    <RoomLinkListener/>
    <LiveRoomProvider><NavigationContainer theme={theme}><RootNavigator/></NavigationContainer></LiveRoomProvider>
  </PhotoViewerProvider>;
}
export default function App(){return <SafeAreaProvider><AutomaticUpdates/><AppErrorBoundary><AuthProvider><AccountContent/></AuthProvider></AppErrorBoundary></SafeAreaProvider>}
