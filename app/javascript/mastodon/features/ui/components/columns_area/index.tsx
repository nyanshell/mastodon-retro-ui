import { useCallback, useRef } from 'react';

import classNames from 'classnames';
import { useLocation } from 'react-router-dom';

import { ComposeButton } from '@/mastodon/features/compose/trigger';
import { NavigationPanel } from '@/mastodon/features/navigation_panel';
import {
  MobileNavigation,
  SlideOutNavigation,
} from '@/mastodon/features/navigation_panel/mobile_nav';
import { useScrollSensor } from '@/mastodon/hooks/useScrollSensor';
import { useStorageState } from '@/mastodon/hooks/useStorage';
import { useIdentity } from '@/mastodon/identity_context';
import { Footer } from 'mastodon/features/custom_homepage/components/footer';

import { useBreakpoint } from '../../hooks/useBreakpoint';
import { RetroComposeBox } from '../retro/compose_box';
import { RetroHeader } from '../retro/header';
import { RetroSidebar } from '../retro/sidebar';

import { MultiColumnContent } from './multi_column_content';
import classes from './styles.module.scss';
import multiColClasses from './styles_multi_column.module.scss';

export const ColumnsArea: React.FC<{
  singleColumn?: boolean;
  minimalShell?: boolean;
  children: React.ReactElement | React.ReactElement[];
  ref?: React.Ref<HTMLDivElement>;
}> = ({ children, minimalShell, singleColumn, ref }) => {
  const isMobile = useBreakpoint('openable');
  const { pathname } = useLocation();

  const { accountId } = useIdentity();
  const shouldFocusToggleButtonRef = useRef(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useStorageState<boolean>(
    `navigation-sidebar-collapsed${singleColumn ? '' : '-multi-column'}`,
    singleColumn ? false : true,
    { prefix: accountId },
  );
  const toggleIsCollapsed = useCallback(() => {
    shouldFocusToggleButtonRef.current = true;
    setIsSidebarCollapsed(!isSidebarCollapsed);
  }, [isSidebarCollapsed, setIsSidebarCollapsed]);

  const multiColScrollSensor = useScrollSensor();

  if (minimalShell) {
    return (
      <div ref={ref} className={classNames(classes.root, classes.rootMinimal)}>
        {isMobile && <MobileNavigation />}
        <div className={classes.main}>
          <div>{children}</div>

          <Footer />
        </div>
      </div>
    );
  }

  if (singleColumn) {
    return (
      <div ref={ref} className='retro-layout'>
        <RetroHeader />
        <div className='retro-shell'>
          <main className={classNames(classes.main, 'retro-shell__main')}>
            {pathname === '/home' && <RetroComposeBox />}
            {children}
          </main>
          <RetroSidebar />
        </div>
        <SlideOutNavigation fullNavigation />
        <ComposeButton />
      </div>
    );
  }

  return (
    <main
      ref={ref}
      className={multiColClasses.root}
      data-collapsed={isSidebarCollapsed}
    >
      <div
        className={multiColClasses.navigationWrapper}
        data-is-scrolled={!multiColScrollSensor.isInViewport}
      >
        <NavigationPanel
          multiColumn
          collapsed={isSidebarCollapsed}
          onToggleCollapsed={toggleIsCollapsed}
          shouldFocusToggleButtonRef={shouldFocusToggleButtonRef}
        />
      </div>
      {multiColScrollSensor.sensor}
      <ComposeButton />
      <MultiColumnContent>{children}</MultiColumnContent>
    </main>
  );
};
