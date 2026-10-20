import { useEffect } from 'react';

import { FormattedMessage } from 'react-intl';

import { mountCompose, unmountCompose } from 'mastodon/actions/compose';
import { ComposeForm } from 'mastodon/features/compose/form';
import { useConfirmBeforePageClose } from 'mastodon/hooks/useConfirmBeforePageClose';
import { useIdentity } from 'mastodon/identity_context';
import { selectComposerIsChanged } from 'mastodon/reducers/slices/composer';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

/**
 * "What's happening?" compose box shown above the home timeline in the
 * single-column 2010-style layout.
 */
export const RetroComposeBox: React.FC = () => {
  const dispatch = useAppDispatch();
  const { signedIn } = useIdentity();

  // The inline and modal forms share one draft and textarea ID. Only mount
  // the inline form while the modal (including its minimized state) is closed.
  const hideComposer = useAppSelector(
    (state) => state.composer.displayState !== 'hidden',
  );
  const isChanged = useAppSelector(selectComposerIsChanged);
  useConfirmBeforePageClose(signedIn && !hideComposer && isChanged);

  useEffect(() => {
    dispatch(mountCompose());
    return () => {
      dispatch(unmountCompose());
    };
  }, [dispatch]);

  if (!signedIn) {
    return null;
  }

  return (
    <div className='retro-compose'>
      <h2 className='retro-compose__heading'>
        <FormattedMessage
          id='retro.whats_happening'
          defaultMessage="What's happening?"
        />
      </h2>

      {!hideComposer && <ComposeForm noMinimize />}
    </div>
  );
};
