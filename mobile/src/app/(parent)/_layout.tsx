import { NativeTabs } from 'expo-router/native-tabs';

import { colors } from '@/constants/theme';
import { ChildProvider } from '@/features/portal/child-context';
import { useI18n } from '@/i18n';

/** Parents (and students): five tabs about the selected child. */
export default function ParentTabs() {
  const { t } = useI18n();
  return (
    <ChildProvider>
      <NativeTabs tintColor={colors.primary}>
        <NativeTabs.Trigger name="home">
          <NativeTabs.Trigger.Label>{t.tabs.home}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="homework">
          <NativeTabs.Trigger.Label>{t.tabs.homework}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="book.fill" md="menu_book" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="diary">
          <NativeTabs.Trigger.Label>{t.tabs.diary}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="square.and.pencil" md="edit_note" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="fees">
          <NativeTabs.Trigger.Label>{t.tabs.fees}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="indianrupeesign.circle.fill" md="currency_rupee" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="notices">
          <NativeTabs.Trigger.Label>{t.tabs.notices}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="bell.fill" md="notifications" />
        </NativeTabs.Trigger>
      </NativeTabs>
    </ChildProvider>
  );
}
