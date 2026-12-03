import { MemoryRouter } from 'react-router-dom';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw/http';
import { expect, within } from 'storybook/test';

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
    children: <Status id='1' />,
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
