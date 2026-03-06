import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { AppStoreProvider } from '@/store/app-store';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <AppStoreProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="estoque/entrada"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="estoque/saida"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="estoque/inventario"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="meu-negocio"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="suporte"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
        </Stack>
        <StatusBar style="light" backgroundColor="#4A5568" translucent={false} />
      </ThemeProvider>
    </AppStoreProvider>
  );
}
