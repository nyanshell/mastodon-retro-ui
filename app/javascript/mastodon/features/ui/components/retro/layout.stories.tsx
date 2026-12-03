import { MemoryRouter } from 'react-router-dom';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw/http';
import { expect, within } from 'storybook/test';

import { Column } from '@/mastodon/components/column';
import { ColumnHeader } from '@/mastodon/components/column_header';
import { Status } from '@/mastodon/components/status';
import {
  accountFactoryImmutable,
  statusFactoryImmutable,
} from '@/testing/factories';

import ModalContainer from '../../containers/modal_container';
import { ColumnsArea } from '../columns_area';

const meta = {
  title: 'Retro/Layout',
  component: ColumnsArea,
  args: {
    singleColumn: true,
    children: (
      <Column>
        <ColumnHeader title='Home' />
        <Status id='1' />
      </Column>
    ),
  },
  render(args) {
    return (
      <MemoryRouter initialEntries={['/home']}>
        <ColumnsArea {...args} />
        <ModalContainer />
      </MemoryRouter>
    );
  },
  parameters: {
    layout: 'fullscreen',
    msw: {
      handlers: {
        announcements: http.get('/api/v1/announcements', () =>
          HttpResponse.json([]),
        ),
      },
    },
    state: {
      accounts: {
        '1': accountFactoryImmutable(),
        '123': accountFactoryImmutable({ id: '123' }),
      },
      statuses: { '1': statusFactoryImmutable() },
      compose: { language: 'en' },
    },
  },
} satisfies Meta<typeof ColumnsArea>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Home: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const headerElement = canvasElement.querySelector<HTMLElement>(
      'header.retro-header',
    );
    if (!headerElement) throw new Error('Retro header is missing');
    await expect(canvas.getByText("What's happening?")).toBeVisible();
    await expect(canvasElement.querySelectorAll('#composer-text')).toHaveLength(
      1,
    );
    const shell = canvasElement.querySelector<HTMLElement>('.retro-shell');
    const columnHeader = canvas
      .getByRole('heading', { name: 'Home', level: 1 })
      .closest('header');
    if (!shell || !columnHeader) {
      throw new Error('Retro shell or column header is missing');
    }
    await expect(getComputedStyle(columnHeader).backgroundColor).toBe(
      getComputedStyle(shell).backgroundColor,
    );
    const composeForm = canvasElement.querySelector<HTMLElement>(
      '.retro-compose form',
    );
    const columnHeaderLayout = columnHeader.firstElementChild;
    if (!composeForm || !(columnHeaderLayout instanceof HTMLElement)) {
      throw new Error('Compose form or column header layout is missing');
    }
    await expect(getComputedStyle(columnHeaderLayout).borderTopLeftRadius).toBe(
      getComputedStyle(composeForm).borderTopLeftRadius,
    );
  },
};

export const LoggedOut: Story = {
  globals: { loggedIn: 'false' },
  async play({ canvasElement }) {
    const headerElement = canvasElement.querySelector<HTMLElement>(
      'header.retro-header',
    );
    if (!headerElement) throw new Error('Retro header is missing');
    const header = within(headerElement);
    await expect(canvasElement.querySelector('#composer-text')).toBeNull();
    await expect(header.getByRole('button', { name: /More/ })).toBeVisible();
  },
};
