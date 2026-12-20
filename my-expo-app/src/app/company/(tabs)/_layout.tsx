import { Tabs } from 'expo-router';
import { FileText, House, MessageSquareMore, Search, UserRound } from '@/components/icons';

import { TabBar } from '@/components/layout/TabBar';
import { useUnreadChats } from '@/features/chat/hooks/useUnreadChats';

/** Company bottom tabs (Figma): Home, Posts, Talent, Chat, Profile. */
export default function CompanyTabs() {
  const unread = useUnreadChats();
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <TabBar
          {...props}
          tabs={{
            dashboard: { label: 'Home', icon: House },
            listings: { label: 'Posts', icon: FileText },
            talent: { label: 'Talent', icon: Search },
            chats: { label: 'Chat', icon: MessageSquareMore, badge: unread },
            profile: { label: 'Profile', icon: UserRound },
          }}
        />
      )}>
      <Tabs.Screen name="dashboard" />
      <Tabs.Screen name="listings" />
      <Tabs.Screen name="talent" />
      <Tabs.Screen name="chats" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
