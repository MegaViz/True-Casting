import { Tabs } from 'expo-router';
import { FileText, House, MessageSquareMore, UserRound } from '@/components/icons';

import { TabBar } from '@/components/layout/TabBar';
import { useUnreadChats } from '@/features/chat/hooks/useUnreadChats';

/** Talent bottom tabs (Figma): Home, Applications, Chats, Profile. */
export default function TalentTabs() {
  const unread = useUnreadChats();
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <TabBar
          {...props}
          tabs={{
            home: { label: 'Home', icon: House },
            applications: { label: 'Applications', icon: FileText },
            chats: { label: 'Chats', icon: MessageSquareMore, badge: unread },
            profile: { label: 'Profile', icon: UserRound },
          }}
        />
      )}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="applications" />
      <Tabs.Screen name="chats" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
