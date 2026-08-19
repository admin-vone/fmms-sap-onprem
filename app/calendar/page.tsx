'use client';

import { CalendarMain } from '@/components/calendar/calendar-main';

/**
 * CalendarMain owns the PageLayout/PageHeader/PageContent shell, because the title and toolbar are
 * part of that component. Wrapping it in a second PageLayout here would nest two `h-full flex-col`
 * containers, the inner one would never receive a height, and the fixed header would not pin.
 */
export default function CalendarPage() {
  return <CalendarMain />;
}
