import { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import TodayVisitsScreen from './src/screens/TodayVisitsScreen';
import AddVisitScreen from './src/screens/AddVisitScreen';
import { getDatabase } from './src/database/database';

export type RootStackParamList = { Today: undefined; AddVisit: undefined };
const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  useEffect(() => { void getDatabase().catch((error) => console.error('Database initialization failed', error)); }, []);
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="dark" />
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="Today" component={TodayVisitsScreen} />
          <Stack.Screen name="AddVisit" component={AddVisitScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
