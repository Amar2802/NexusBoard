import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import BoardPage from '../pages/BoardPage';
import api from '../services/api';

const socketHandlers = {};
const mockSocket = {
  connected: true,
  emit: vi.fn((event, _arg, cb) => {
    if (event === 'board:join' && typeof cb === 'function') {
      cb({ ok: true });
    }
  }),
  on: vi.fn((event, fn) => {
    socketHandlers[event] = fn;
  }),
  off: vi.fn((event) => {
    delete socketHandlers[event];
  }),
};

vi.mock('../socket/socketClient', () => ({
  getSocket: () => mockSocket,
  isDuplicateEvent: () => false,
}));

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  getApiErrorMessage: (err, fallback) => err?.message || fallback,
}));

describe('Kanban BoardPage & Real-Time Socket Events', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(socketHandlers).forEach((k) => delete socketHandlers[k]);

    api.get.mockImplementation((url) => {
      if (url.startsWith('/boards/')) {
        return Promise.resolve({
          data: {
            data: {
              board: {
                _id: 'b1',
                title: 'Sprint Board',
                description: 'Engineering sprint',
                workspace: 'w1',
                columns: [
                  { id: 'todo', title: 'To Do' },
                  { id: 'in_progress', title: 'In Progress' },
                  { id: 'done', title: 'Done' },
                ],
              },
              members: [
                { user: { _id: 'u1', name: 'Alice', email: 'alice@example.com' }, role: 'owner' },
              ],
              role: 'owner',
            },
          },
        });
      }
      if (url.startsWith('/tasks/board/')) {
        return Promise.resolve({
          data: {
            data: {
              tasks: [
                {
                  _id: 't1',
                  title: 'Setup MongoDB Indexes',
                  description: 'Add compound index',
                  status: 'todo',
                  priority: 'high',
                  position: 1000,
                  labels: ['db'],
                  subtasks: [
                    { _id: 's1', title: 'Add index', completed: true },
                    { _id: 's2', title: 'Verify explain plan', completed: false },
                  ],
                },
                {
                  _id: 't2',
                  title: 'Design Neumorphic Cards',
                  description: '',
                  status: 'done',
                  priority: 'low',
                  position: 1000,
                  labels: [],
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });
  });

  it('renders columns, filters tasks, and handles incoming Socket.IO task:created', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/boards/b1']}>
            <Routes>
              <Route path="/boards/:boardId" element={<BoardPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Sprint Board')).toBeInTheDocument();
    });

    expect(screen.getByText('Setup MongoDB Indexes')).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByText('Design Neumorphic Cards')).toBeInTheDocument();

    // Filter by search
    await user.type(screen.getByPlaceholderText(/search tasks/i), 'MongoDB');
    expect(screen.getByText('Setup MongoDB Indexes')).toBeInTheDocument();
    expect(screen.queryByText('Design Neumorphic Cards')).not.toBeInTheDocument();

    // Clear search and verify real-time socket event adds a new task
    await user.clear(screen.getByPlaceholderText(/search tasks/i));
    act(() => {
      socketHandlers['task:created']?.({
        eventId: 'evt-1',
        task: {
          _id: 't3',
          title: 'Live Socket Task',
          description: 'Added by teammate',
          status: 'in_progress',
          priority: 'medium',
          position: 1000,
          labels: [],
        },
      });
    });

    expect(screen.getByText('Live Socket Task')).toBeInTheDocument();

    // Open New Task modal and create a task
    api.post.mockResolvedValueOnce({
      data: {
        data: {
          task: {
            _id: 't4',
            title: 'Modal Created Task',
            description: 'Created via UI',
            status: 'todo',
            priority: 'high',
            position: 2000,
            labels: [],
          },
        },
      },
    });

    await user.click(screen.getByRole('button', { name: /new task/i }));
    await user.type(screen.getByPlaceholderText(/implement socket\.io/i), 'Modal Created Task');
    await user.click(screen.getByRole('button', { name: /create task/i }));

    await waitFor(() => {
      expect(screen.getByText('Modal Created Task')).toBeInTheDocument();
    });

    // Simulate task:deleted over Socket.IO
    act(() => {
      socketHandlers['task:deleted']?.({
        eventId: 'evt-del-1',
        taskId: 't4',
      });
    });

    expect(screen.queryByText('Modal Created Task')).not.toBeInTheDocument();
  });
});
