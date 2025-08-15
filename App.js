import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    // SDK 53+: use banner/list instead of alert
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false
  })
});

const STORAGE_KEYS = {
  habits: 'habits:v1',
  reminderEnabled: 'reminder:enabled',
  reminderNotificationId: 'reminder:notificationId'
};

function getTodayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function calculateStreak(history) {
  // Counts consecutive days completed up to today
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 3650; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (history[key]) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export default function App() {
  const [habits, setHabits] = useState([]);
  const [newHabitName, setNewHabitName] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const isFirstLoadRef = useRef(true);

  const loadFromStorage = useCallback(async () => {
    try {
      const [habitsJson, reminderEnabledJson] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.habits),
        AsyncStorage.getItem(STORAGE_KEYS.reminderEnabled)
      ]);
      if (habitsJson) {
        setHabits(JSON.parse(habitsJson));
      }
      if (reminderEnabledJson) {
        setReminderEnabled(JSON.parse(reminderEnabledJson));
      }
    } catch (e) {
      console.warn('Failed to load data', e);
    }
  }, []);

  const saveHabits = useCallback(async (nextHabits) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.habits, JSON.stringify(nextHabits));
    } catch (e) {
      console.warn('Failed to save habits', e);
    }
  }, []);

  useEffect(() => {
    loadFromStorage();
  }, [loadFromStorage]);

  useEffect(() => {
    if (!isFirstLoadRef.current) {
      saveHabits(habits);
    } else {
      isFirstLoadRef.current = false;
    }
  }, [habits, saveHabits]);

  const onAddHabit = useCallback(() => {
    const name = newHabitName.trim();
    if (!name) return;
    const newHabit = {
      id: `${Date.now()}`,
      name,
      createdAt: Date.now(),
      history: {}
    };
    const nextHabits = [newHabit, ...habits];
    setHabits(nextHabits);
    setNewHabitName('');
  }, [newHabitName, habits]);

  const onToggleDoneToday = useCallback((habitId) => {
    const todayKey = getTodayKey();
    const nextHabits = habits.map((h) => {
      if (h.id !== habitId) return h;
      const nextHistory = { ...(h.history || {}) };
      nextHistory[todayKey] = !nextHistory[todayKey];
      return { ...h, history: nextHistory };
    });
    setHabits(nextHabits);
  }, [habits]);

  const onDeleteHabit = useCallback((habitId) => {
    Alert.alert('Delete habit', 'Are you sure you want to delete this habit?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => setHabits(habits.filter((h) => h.id !== habitId)) }
    ]);
  }, [habits]);

  const totalStats = useMemo(() => {
    const todayKey = getTodayKey();
    const total = habits.length;
    const doneToday = habits.filter((h) => (h.history || {})[todayKey]).length;
    return { total, doneToday };
  }, [habits]);

  const requestNotificationPermissions = useCallback(async () => {
    if (!Device.isDevice) {
      Alert.alert('Notifications unavailable on this device (emulator)');
      return false;
    }
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      Alert.alert('Permission required', 'Enable notifications in settings to receive daily reminders.');
      return false;
    }
    return true;
  }, []);

  const ensureAndroidChannel = useCallback(async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('daily-reminders', {
        name: 'Daily Reminders',
        importance: Notifications.AndroidImportance.DEFAULT
      });
    }
  }, []);

  const scheduleDailyReminder = useCallback(async () => {
    const granted = await requestNotificationPermissions();
    if (!granted) return;
    await ensureAndroidChannel();

    const existingId = await AsyncStorage.getItem(STORAGE_KEYS.reminderNotificationId);
    if (existingId) {
      try { await Notifications.cancelScheduledNotificationAsync(existingId); } catch {}
    }

    const triggerHour = 9; // 9:00 AM local time
    const triggerMinute = 0;
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Time to check your habits',
        body: 'Mark off what you have completed today!',
        sound: null
      },
      trigger: {
        channelId: Platform.OS === 'android' ? 'daily-reminders' : undefined,
        hour: triggerHour,
        minute: triggerMinute,
        repeats: true
      }
    });
    await AsyncStorage.setItem(STORAGE_KEYS.reminderNotificationId, id);
  }, [ensureAndroidChannel, requestNotificationPermissions]);

  const cancelDailyReminder = useCallback(async () => {
    const existingId = await AsyncStorage.getItem(STORAGE_KEYS.reminderNotificationId);
    if (existingId) {
      try { await Notifications.cancelScheduledNotificationAsync(existingId); } catch {}
      await AsyncStorage.removeItem(STORAGE_KEYS.reminderNotificationId);
    }
  }, []);

  const onToggleReminder = useCallback(async (value) => {
    setReminderEnabled(value);
    await AsyncStorage.setItem(STORAGE_KEYS.reminderEnabled, JSON.stringify(value));
    if (value) {
      await scheduleDailyReminder();
    } else {
      await cancelDailyReminder();
    }
  }, [cancelDailyReminder, scheduleDailyReminder]);

  const onTestNotification = useCallback(async () => {
    const granted = await requestNotificationPermissions();
    if (!granted) return;
    await ensureAndroidChannel();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Test notification',
        body: 'This is a local test from Habit Buddy.'
      },
      trigger: {
        seconds: 1,
        channelId: Platform.OS === 'android' ? 'daily-reminders' : undefined
      }
    });
  }, [ensureAndroidChannel, requestNotificationPermissions]);

  const renderHabitItem = ({ item }) => {
    const todayKey = getTodayKey();
    const doneToday = (item.history || {})[todayKey] || false;
    const streak = calculateStreak(item.history || {});
    return (
      <View style={styles.habitItem}>
        <Pressable style={styles.checkbox} onPress={() => onToggleDoneToday(item.id)}>
          <View style={[styles.checkboxBox, doneToday && styles.checkboxBoxChecked]} />
        </Pressable>
        <View style={styles.habitContent}>
          <Text style={styles.habitName}>{item.name}</Text>
          <Text style={styles.habitMeta}>Streak: {streak} day{streak === 1 ? '' : 's'}</Text>
        </View>
        <Pressable style={styles.deleteBtn} onPress={() => onDeleteHabit(item.id)}>
          <Text style={styles.deleteBtnText}>Delete</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style={Platform.OS === 'ios' ? 'dark' : 'auto'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
        <Text style={styles.title}>Habit Buddy</Text>

        <View style={styles.addRow}>
          <TextInput
            value={newHabitName}
            onChangeText={setNewHabitName}
            placeholder="Add a new habit (e.g., Read 10 pages)"
            style={styles.input}
            returnKeyType="done"
            onSubmitEditing={onAddHabit}
          />
          <Pressable style={styles.addBtn} onPress={onAddHabit}>
            <Text style={styles.addBtnText}>Add</Text>
          </Pressable>
        </View>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryText}>Today: {totalStats.doneToday} / {totalStats.total} completed</Text>
        </View>

        <FlatList
          data={habits}
          keyExtractor={(item) => item.id}
          renderItem={renderHabitItem}
          contentContainerStyle={habits.length === 0 ? styles.listEmpty : undefined}
          ListEmptyComponent={<Text style={styles.emptyText}>No habits yet. Add your first one above.</Text>}
        />

        <View style={styles.reminderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reminderTitle}>Daily reminder</Text>
            <Text style={styles.reminderSubtitle}>Sends a notification every day at 9:00 AM</Text>
          </View>
          <Switch value={reminderEnabled} onValueChange={onToggleReminder} />
        </View>

        <Pressable style={styles.testBtn} onPress={onTestNotification}>
          <Text style={styles.testBtnText}>Test notification</Text>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F7F7F7'
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 12
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center'
  },
  input: {
    flex: 1,
    backgroundColor: 'white',
    borderColor: '#E1E1E1',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 44
  },
  addBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  addBtnText: {
    color: 'white',
    fontWeight: '600'
  },
  summaryRow: {
    marginTop: 12,
    marginBottom: 8
  },
  summaryText: {
    color: '#555'
  },
  listEmpty: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyText: {
    color: '#777'
  },
  habitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderColor: '#EFEFEF',
    borderWidth: 1
  },
  checkbox: {
    paddingRight: 12
  },
  checkboxBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#2563EB',
    backgroundColor: 'transparent'
  },
  checkboxBoxChecked: {
    backgroundColor: '#2563EB'
  },
  habitContent: {
    flex: 1
  },
  habitName: {
    fontSize: 16,
    fontWeight: '600'
  },
  habitMeta: {
    color: '#666',
    marginTop: 4
  },
  deleteBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  deleteBtnText: {
    color: '#DC2626',
    fontWeight: '600'
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
    marginBottom: 12,
    borderColor: '#EFEFEF',
    borderWidth: 1
  },
  reminderTitle: {
    fontWeight: '700',
    fontSize: 16
  },
  reminderSubtitle: {
    color: '#666',
    marginTop: 2
  },
  testBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 32
  },
  testBtnText: {
    color: 'white',
    fontWeight: '700'
  }
});
