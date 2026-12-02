import { useCallback, useState } from 'react';
import { AppShell } from './components/layout/AppShell.jsx';
import { ArchiveView } from './features/archive/ArchiveView.jsx';
import { StatsView } from './features/stats/StatsView.jsx';
import { TodayView } from './features/today/TodayView.jsx';
import { useDailyGame } from './features/today/useDailyGame.js';
import { formatChallengeDate } from './utils/format-date.js';

const TAB_LABELS = {
  today: 'Today',
  archive: 'Archive',
  stats: 'Stats',
};

export default function App() {
  const [activeTab, setActiveTab] = useState('today');
  const [notice, setNotice] = useState(null);
  const [politeAnnouncement, setPoliteAnnouncement] = useState('');
  const [assertiveAnnouncement, setAssertiveAnnouncement] = useState('');

  const handleAnnounce = useCallback((nextNotice) => {
    if (!nextNotice?.text) return;
    if (nextNotice.priority === 'assertive') {
      setAssertiveAnnouncement(nextNotice.text);
    } else {
      setPoliteAnnouncement(nextNotice.text);
    }
  }, []);

  const game = useDailyGame({ onAnnounce: handleAnnounce });

  function handleSelectTab(tabId) {
    setActiveTab(tabId);
    setNotice(null);
    setPoliteAnnouncement(`Switched to ${TAB_LABELS[tabId]} view.`);
  }

  const challengeDateLabel =
    formatChallengeDate(game.session?.challengeDate) ||
    (game.phase === 'loading'
      ? "Loading today's challenge..."
      : game.phase === 'unavailable'
        ? 'Today · IST'
        : 'Daily Challenge · IST');

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      challengeDateLabel={challengeDateLabel}
      statusProps={{
        phase: game.phase,
        isSyncing: game.isSyncing,
        hasError: Boolean(game.loadError),
        sessionStatus: game.session?.status,
      }}
      notice={notice}
      onDismissNotice={() => setNotice(null)}
      politeAnnouncement={politeAnnouncement}
      assertiveAnnouncement={assertiveAnnouncement}
    >
      {activeTab === 'today' ? <TodayView game={game} /> : null}
      {activeTab === 'archive' ? <ArchiveView /> : null}
      {activeTab === 'stats' ? <StatsView /> : null}
    </AppShell>
  );
}
