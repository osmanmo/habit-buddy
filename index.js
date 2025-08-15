import { registerRootComponent } from 'expo';
import * as Notifications from 'expo-notifications';
import App from './App';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false
  })
});

registerRootComponent(App);
