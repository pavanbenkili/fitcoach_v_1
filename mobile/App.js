import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

// The FitCoach website this app shows. Set EXPO_PUBLIC_SITE_URL in eas.json to change it.
const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL || 'https://pavanbenkili.github.io/fitcoach_v_1/';
const SITE_ORIGIN = new URL(SITE_URL).origin;
const BG = '#EDF1F2';
const PRIMARY = '#2F6F7E';

function Shell() {
  const webRef = useRef(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // Android back button: go back inside the site first, then leave the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webRef.current) {
        webRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  // Keep navigation on the FitCoach site; open any other link in the phone's browser.
  const shouldLoad = useCallback((req) => {
    if (req.url.startsWith(SITE_ORIGIN) || req.url.startsWith('about:') || req.url.startsWith('blob:')) return true;
    Linking.openURL(req.url).catch(() => {});
    return false;
  }, []);

  const retry = () => {
    setFailed(false);
    setLoading(true);
    webRef.current?.reload();
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="dark" backgroundColor={BG} />
      {failed ? (
        <View style={styles.center}>
          <Text style={styles.title}>Can't reach FitCoach</Text>
          <Text style={styles.sub}>Check your internet connection and try again.</Text>
          <Pressable style={styles.btn} onPress={retry}>
            <Text style={styles.btnText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <WebView
          ref={webRef}
          source={{ uri: SITE_URL }}
          style={styles.web}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          setSupportMultipleWindows={false}
          pullToRefreshEnabled
          onNavigationStateChange={(s) => setCanGoBack(s.canGoBack)}
          onShouldStartLoadWithRequest={shouldLoad}
          onLoadEnd={() => setLoading(false)}
          onError={() => setFailed(true)}
          onHttpError={(e) => {
            if (e.nativeEvent.statusCode >= 500) setFailed(true);
          }}
        />
      )}
      {loading && !failed ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator size="large" color={PRIMARY} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  web: { flex: 1, backgroundColor: BG },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: BG },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 20, fontWeight: '700', color: '#12191D', marginBottom: 8 },
  sub: { fontSize: 15, color: '#4A5A60', textAlign: 'center', marginBottom: 20 },
  btn: { backgroundColor: PRIMARY, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
