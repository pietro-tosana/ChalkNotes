// SPDX-License-Identifier: AGPL-3.0-only
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef } from 'react';
import { projects } from '../db/projects';
import { ExploreScreen } from '../features/explore/ExploreScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { LibrarySheets, NoticeToast } from '../features/library/LibrarySheets';
import { ProjectsScreen } from '../features/library/ProjectsScreen';
import { useThumbs } from '../features/library/useThumbs';
import { WhatsNew } from '../features/news/WhatsNew';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { Tour } from '../features/tour/Tour';
import { isExample } from '../model/samples';
import { rememberTab, type TabName } from './router';
import { TabBar } from './TabBar';

/** The four main screens with the tab bar, sharing one project list and the project sheets. */
export function TabsShell({ tab }: { tab: TabName }) {
  const data = useLiveQuery(() => projects.list(), []);
  const list = data?.projects ?? [];
  const thumbs = useThumbs(data?.projects);

  // Each tab starts from the top.
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
    rememberTab(tab);
  }, [tab]);

  return (
    <div className="flex h-full flex-col">
      <main ref={main} className="min-h-0 flex-1 overflow-y-auto">
        <NoticeToast />
        {data &&
          (tab === 'home' ? (
            <HomeScreen list={list} thumbs={thumbs} />
          ) : tab === 'projects' ? (
            <ProjectsScreen list={list} broken={data.broken.length} thumbs={thumbs} />
          ) : tab === 'explore' ? (
            <ExploreScreen list={list} />
          ) : (
            <ProfileScreen list={list} />
          ))}
      </main>
      <TabBar active={tab} />
      <LibrarySheets list={list} />
      <Tour key={tab} name={tab} ready={!!data} context={{ examples: list.some(isExample) }} />
      <WhatsNew tab={tab} ready={!!data} />
    </div>
  );
}
