import { DarkTheme, DefaultTheme, type Href, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Colors, Spacing, Type } from '@/constants/theme';
import { syncNotifications } from '@/lib/notifications';
import { AuthProvider, useAuth } from '@/store/auth';
import { KeyboardDoneBar } from '@/components/keyboard-done';
import { TransactionSheetProvider } from '@/components/transaction-sheet';
import { ChatProvider } from '@/store/chat';
import { FleetProvider, useFleet } from '@/store/fleet';
import { ThemePreferenceProvider } from '@/store/theme';

SplashScreen.preventAutoHideAsync();


const navTheme = (scheme: 'light' | 'dark') => {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = Colors[scheme];
  return {
    ...base,
    colors: { ...base.colors, primary: c.accent, background: c.background, card: c.backgroundElement, text: c.text, border: c.border },
  };
};

function Routes() {
  const { status, signOut } = useAuth();
  const { ready, onboarded, role, loadError, reload } = useFleet();

  // Нативна заставка тримається, доки застосунок її не зніме (це робить AnimatedSplashOverlay на головному екрані). Екран помилки
  // завантаження її не рендерить, тож без цього помилка ховалась би за заставкою, і застосунок «зависав» на ній.
  const failed = status === 'in' && !ready && !!loadError;
  useEffect(() => {
    if (failed) void SplashScreen.hideAsync();
  }, [failed]);

  // Після виходу (чи видалення акаунта) на телефоні не має лишитись жодного запланованого сповіщення
  useEffect(() => {
    if (status === 'out') syncNotifications([]);
  }, [status]);

  if (status === 'loading') return null;

  const authed = status === 'in';
  // Головний екран ролі. Без явного redirectTo Expo Router після входу чи онбордингу веде на «перший доступний» екран,
  // упорядкований за довжиною назви, і стартовим стає випадковий короткий екран (наприклад, legal). Тому переходи задані явно.
  const home: Href = role === 'renter' ? '/renter' : '/';

  // Після входу чекаємо на дані із сервера; якщо не вдалося — даємо спробувати ще раз
  if (authed && !ready) {
    if (!loadError) return null;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: Spacing.four }}>
        <ThemedText type="subtitle">Не вдалося завантажити дані</ThemedText>
        <ThemedText type="default" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          {loadError}
        </ThemedText>
        <Button title="Спробувати ще раз" onPress={reload} />
        <Button title="Вийти з акаунту" variant="secondary" onPress={() => void signOut()} />
      </View>
    );
  }

  return (
    <>
      <AnimatedSplashOverlay />
      <Stack screenOptions={{ headerShadowVisible: false, headerTitleStyle: { fontWeight: '600', fontSize: Type.headline.fontSize }, headerLargeTitleShadowVisible: false }}>
        <Stack.Protected guard={!authed} redirectTo={authed ? (onboarded ? home : '/onboarding') : undefined}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="forgot" options={{ title: 'Відновлення пароля', headerBackTitle: 'Назад' }} />
        </Stack.Protected>
        <Stack.Protected guard={authed && !onboarded} redirectTo={authed ? home : undefined}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        </Stack.Protected>
        {/* Власник авто: облік, звіти, оголошення й запити на оренду */}
        <Stack.Protected guard={authed && onboarded && role === 'owner'} redirectTo={authed && onboarded ? '/renter' : undefined}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="car/[id]" options={{ title: 'Авто', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="car/analytics" options={{ headerShown: false }} />
          <Stack.Screen name="reminders" options={{ title: 'Нагадування', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="car/new" options={{ title: 'Нове авто', presentation: 'modal' }} />
          <Stack.Screen name="car/listing" options={{ title: 'Оголошення', presentation: 'modal' }} />
          <Stack.Screen name="car/edit" options={{ title: 'Редагувати авто', presentation: 'modal' }} />
          <Stack.Screen name="reminder/new" options={{ title: 'Нове нагадування', presentation: 'modal' }} />
          <Stack.Screen name="wanted/offer" options={{ title: 'Пропозиція орендарю', presentation: 'modal' }} />
        </Stack.Protected>
        {/* Орендар: пошук авто й запити */}
        <Stack.Protected guard={authed && onboarded && role === 'renter'} redirectTo={authed && onboarded ? '/' : undefined}>
          <Stack.Screen name="renter" options={{ headerShown: false }} />
          <Stack.Screen name="market/[id]" options={{ title: 'Авто', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="market/request" options={{ title: 'Запит на оренду', presentation: 'modal' }} />
          <Stack.Screen name="wanted/new" options={{ title: 'Шукаю авто', presentation: 'modal' }} />
          <Stack.Screen name="wanted/[id]" options={{ title: 'Шукаю авто', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="rentals/archive" options={{ title: 'Архів оренд', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="deals/[id]" options={{ title: 'Оренда', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="deals/analytics" options={{ headerShown: false }} />
        </Stack.Protected>
        {/* Спільне для обох ролей; стоїть останнім, щоб не ставати стартовим екраном */}
        <Stack.Protected guard={authed && onboarded}>
          <Stack.Screen name="payments/[id]" options={{ title: 'Платіж', headerBackTitle: 'Назад', presentation: 'modal' }} />
          <Stack.Screen name="deposit/[id]" options={{ title: 'Застава', headerBackTitle: 'Назад', presentation: 'modal' }} />
          <Stack.Screen name="contracts/[id]" options={{ title: 'Договір', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="chats/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="transaction/[id]" options={{ title: 'Запис', presentation: 'modal' }} />
          <Stack.Screen name="profile" options={{ title: 'Особисті дані', presentation: 'modal' }} />
          <Stack.Screen name="legal" options={{ title: 'Дані для договору', presentation: 'modal' }} />
          <Stack.Screen name="blocked" options={{ title: 'Заблоковані', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="transactions" options={{ title: 'Записи', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="condition/[id]" options={{ title: 'Стан авто', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="checkin/[id]" options={{ title: 'Звіти про авто', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="checkin/report" options={{ title: 'Звіт про авто', presentation: 'modal' }} />
          <Stack.Screen name="user/[id]" options={{ title: 'Профіль', headerBackTitle: 'Назад' }} />
          <Stack.Screen name="car/pick" options={{ headerShown: false, presentation: 'modal' }} />
          <Stack.Screen name="file" options={{ title: 'Файл', headerBackTitle: 'Назад' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return (
    <ThemePreferenceProvider>
      <ThemeProvider value={navTheme(scheme)}>
        <AuthProvider>
          <FleetProvider>
            <ChatProvider>
              <TransactionSheetProvider>
                <Routes />
                <KeyboardDoneBar />
              </TransactionSheetProvider>
            </ChatProvider>
          </FleetProvider>
        </AuthProvider>
      </ThemeProvider>
    </ThemePreferenceProvider>
  );
}
