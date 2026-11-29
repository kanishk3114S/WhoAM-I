import { useState } from 'react';
import { AppShell } from './components/layout/AppShell.jsx';
import { ArchiveView } from './features/archive/ArchiveView.jsx';
import { StatsView } from './features/stats/StatsView.jsx';
import { TodayView } from './features/today/TodayView.jsx';
import { TODAY_MOCK_CHALLENGE } from './features/today/todayMock.js';

const TAB_LABELS = {
  today: 'Today',
  archive: 'Archive',
  stats: 'Stats',
};

export default function App() {
  const [activeTab, setActiveTab] = useState('today');
  const [notice, setNotice] = useState(null);
  const [liveMessage, setLiveMessage] = useState('');

  function handleSelectTab(tabId) {
    setActiveTab(tabId);
    setNotice(null);
    setLiveMessage(`Switched to ${TAB_LABELS[tabId]} view.`);
  }

  function handleAnnounce(nextNotice) {
    setNotice(nextNotice);
    setLiveMessage(nextNotice.text);
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      challengeNumber={TODAY_MOCK_CHALLENGE.challengeNumber}
      challengeDateLabel={TODAY_MOCK_CHALLENGE.challengeDateLabel}
      notice={notice}
      onDismissNotice={() => setNotice(null)}
      liveMessage={liveMessage}
    >
      {activeTab === 'today' ? <TodayView onAnnounce={handleAnnounce} /> : null}
      {activeTab === 'archive' ? <ArchiveView onAnnounce={handleAnnounce} /> : null}
      {activeTab === 'stats' ? <StatsView /> : null}
    </AppShell>
  );
}
