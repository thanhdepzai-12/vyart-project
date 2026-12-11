import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from '../src/App';
import { AuthProvider } from '../src/state/AuthContext';
import { ShopProvider } from '../src/state/ShopContext';
import { photoboothService } from '../src/services/photoboothService';
import * as camera from '../src/photobooth/camera';
import * as composer from '../src/photobooth/composer';
import { saveActivePhotoSession, clearActivePhotoSession } from '../src/photobooth/sessionStore';

const authState = { user: null };

vi.mock('aos', () => ({ default: { init: vi.fn(), refreshHard: vi.fn() } }));

const sampleFrame = {
  id: 11,
  category_id: 3,
  category: { id: 3, name: 'Korean Style', slug: 'korean-style' },
  name: 'Seoul Gold Strip',
  slug: 'seoul-gold-strip',
  description: 'Khung 4 ảnh chuẩn Hàn Quốc',
  frame_url:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  thumbnail_url:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  canvas_width: 1200,
  canvas_height: 3600,
  photo_count: 4,
  layout_config: {
    canvas: { width: 1200, height: 3600 },
    photoCount: 4,
    slots: [
      {
        id: 1,
        captureIndex: 0,
        x: 100,
        y: 100,
        width: 1000,
        height: 750,
        rotation: 0,
        fit: 'cover',
      },
      {
        id: 2,
        captureIndex: 1,
        x: 100,
        y: 950,
        width: 1000,
        height: 750,
        rotation: 0,
        fit: 'cover',
      },
      {
        id: 3,
        captureIndex: 2,
        x: 100,
        y: 1800,
        width: 1000,
        height: 750,
        rotation: 0,
        fit: 'cover',
      },
      {
        id: 4,
        captureIndex: 3,
        x: 100,
        y: 2650,
        width: 1000,
        height: 750,
        rotation: 0,
        fit: 'cover',
      },
    ],
  },
  is_featured: true,
  is_active: true,
  sort_order: 1,
};

function mount(path = '/photobooth') {
  window.history.replaceState({}, '', path);
  return render(
    <BrowserRouter>
      <AuthProvider>
        <ShopProvider>
          <App />
        </ShopProvider>
      </AuthProvider>
    </BrowserRouter>,
  );
}

beforeEach(() => {
  authState.user = null;
  clearActivePhotoSession();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      if (String(url).endsWith('/profile')) {
        return authState.user
          ? Response.json({ data: authState.user })
          : Response.json({ message: 'Unauthenticated.' }, { status: 401 });
      }
      if (String(url).endsWith('/sanctum/csrf-cookie')) return new Response(null, { status: 204 });
      return Response.json({ data: { items: [] } });
    }),
  );
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  HTMLElement.prototype.scrollIntoView = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Photo Booth storefront & admin UI workflows', () => {
  it('renders /photobooth landing with centered frame picks and launches the studio from the capture button', async () => {
    vi.spyOn(photoboothService, 'getFrames').mockResolvedValue({
      items: [sampleFrame],
      meta: { current_page: 1, last_page: 1, total: 1 },
    });

    mount('/photobooth');

    expect(await screen.findByRole('heading', { name: 'Buồng chụp ảnh VYART' })).toBeTruthy();
    expect(await screen.findByText('Seoul Gold Strip')).toBeTruthy();

    // The capture button opens /photobooth/studio
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu chụp' }));
    await waitFor(() => expect(window.location.pathname).toBe('/photobooth/studio'));
  });

  it('allows guests to enter /photobooth/studio, see 8 filters, countdown presets, and handle camera denial cleanly', async () => {
    vi.spyOn(photoboothService, 'getFrames').mockResolvedValue({
      items: [sampleFrame],
      meta: null,
    });

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue({ name: 'NotAllowedError' }),
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
    });

    mount('/photobooth/studio?frame=seoul-gold-strip');

    expect(await screen.findByText('Đã chụp 0 / 4 ảnh')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Hồng nhẹ/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Đen trắng/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: '10s' })).toBeTruthy();

    // Auto-requests browser camera on mount and surfaces clear permission error
    expect(await screen.findByText(/Bạn đã từ chối quyền truy cập camera/)).toBeTruthy();
  });

  it('takes only one photo per press in immediate mode until all slots are filled', async () => {
    vi.spyOn(photoboothService, 'getFrames').mockResolvedValue({ items: [sampleFrame], meta: null });
    vi.spyOn(photoboothService, 'startSession').mockImplementation(() => new Promise(() => {}));
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const stream = { getTracks: () => [], getVideoTracks: () => [] };
    vi.stubGlobal('isSecureContext', true);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
    });
    const capture = vi.spyOn(camera, 'captureFrameFromVideo').mockReturnValue(sampleFrame.frame_url);
    const { container } = mount('/photobooth/studio?frame=seoul-gold-strip');
    const immediate = await screen.findByRole('button', { name: 'Chụp luôn' });
    await waitFor(() => expect(container.querySelector('video.is-live')).toBeTruthy());

    vi.useFakeTimers();
    try {
      fireEvent.click(immediate);
      expect(immediate.getAttribute('aria-pressed')).toBe('true');
      fireEvent.click(screen.getByRole('button', { name: 'Chụp ảnh' }));
      expect(capture).toHaveBeenCalledTimes(1);
      expect(container.querySelector('.pb-countdown-overlay')).toBeNull();
      for (let count = 2; count <= 4; count += 1) {
        act(() => vi.advanceTimersByTime(2000));
        expect(capture).toHaveBeenCalledTimes(count - 1);
        fireEvent.click(screen.getByRole('button', { name: 'Chụp tiếp' }));
        expect(capture).toHaveBeenCalledTimes(count);
      }
      expect(screen.queryByRole('button', { name: 'Chụp tiếp' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Điền ảnh vào khung' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens saved photos as a profile tab and supports deletion', async () => {
    authState.user = { id: 1, email: 'customer@myfcam.vn', role: 'customer' };

    const loadPhotos = vi.spyOn(photoboothService, 'getProfilePhotos').mockResolvedValue({
      items: [
        {
          id: 55,
          frame_name: 'Seoul Gold Strip',
          preview_url: 'https://example.test/signed-private.png',
          mime_type: 'image/png',
          width: 1200,
          height: 3600,
          created_at: '2026-11-29T10:00:00Z',
        },
      ],
      meta: { current_page: 1, last_page: 1 },
    });
    const deleteSpy = vi.spyOn(photoboothService, 'deleteProfilePhoto').mockResolvedValue();
    const nativeConfirm = vi.spyOn(window, 'confirm');

    mount('/profile?tab=software');
    const photoTab = await screen.findByRole('link', { name: 'Ảnh đã chụp' }, { timeout: 4000 });
    expect(loadPhotos).not.toHaveBeenCalled();
    fireEvent.click(photoTab);

    expect(await screen.findByRole('heading', { name: 'Ảnh đã chụp' })).toBeTruthy();
    expect(window.location.pathname + window.location.search).toBe('/profile?tab=photos');
    expect(photoTab.getAttribute('aria-current')).toBe('page');
    expect(await screen.findByText('Seoul Gold Strip')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Xóa/ }));
    const confirmModal = await screen.findByRole('dialog', { name: 'Xóa ảnh vĩnh viễn' });
    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(deleteSpy).not.toHaveBeenCalled();
    fireEvent.click(within(confirmModal).getByRole('button', { name: 'Xác nhận xóa' }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith(55));
  });

  it('redirects the old gallery address to the photos tab', async () => {
    authState.user = { id: 1, email: 'customer@myfcam.vn', role: 'customer' };
    vi.spyOn(photoboothService, 'getProfilePhotos').mockResolvedValue({ items: [] });

    mount('/profile/photos');

    expect(await screen.findByRole('heading', { name: 'Ảnh đã chụp' })).toBeTruthy();
    expect(`${window.location.pathname}${window.location.search}`).toBe('/profile?tab=photos');
  });

  it('lets Admin open Frame Editor at /admin/photobooth/frames/create and add/duplicate/edit slots', async () => {
    authState.user = { id: 1, email: 'admin@myfcam.vn', role: 'admin' };

    vi.spyOn(photoboothService, 'getAdminCategories').mockResolvedValue([
      { id: 3, name: 'Korean Style', slug: 'korean-style' },
    ]);

    mount('/admin/photobooth/frames/create');

    expect(await screen.findByRole('heading', { name: 'Bố trí ô ảnh' }, { timeout: 8000 })).toBeTruthy();
    expect(window.location.pathname).toBe('/admin');
    expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
      view: 'photobooth', tab: 'frames', mode: 'create',
    });
    expect(screen.getByText('Danh sách ô ảnh (4)')).toBeTruthy();

    // Add a 5th slot
    fireEvent.click(screen.getByRole('button', { name: /Thêm ô ảnh/ }));
    expect(screen.getByText('Danh sách ô ảnh (5)')).toBeTruthy();

    // Duplicate selected slot -> 6 slots
    fireEvent.click(screen.getByRole('button', { name: /Nhân bản ô/ }));
    expect(screen.getByText('Danh sách ô ảnh (6)')).toBeTruthy();

    // Update X coordinate numerically
    const xInput = screen.getByLabelText('Tọa độ X (px)');
    fireEvent.change(xInput, { target: { value: '150' } });
    expect(xInput.value).toBe('150');
  });

  it('pairs photos with their slots on mobile and retains assignments when the tray is collapsed', async () => {
    vi.spyOn(composer, 'composePhotoBoothImage').mockResolvedValue({
      blob: new Blob(['png'], { type: 'image/png' }), width: 1200, height: 3600,
    });
    vi.stubGlobal('matchMedia', (media) => ({
      matches: media === '(max-width: 700px), (max-height: 500px) and (pointer: coarse)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    saveActivePhotoSession({
      frame: sampleFrame,
      photos: Array(4).fill(sampleFrame.frame_url),
      slotAssignments: [0, 1, 2, 3],
    });
    const { container } = mount('/photobooth/result');
    const tray = await screen.findByRole('region', { name: 'Ảnh đã chụp và ô khung' });
    const cards = within(tray).getAllByRole('group');
    expect(cards).toHaveLength(4);
    expect(within(cards[0]).getByRole('button', { name: 'Trả ảnh 1 về khay' }).querySelector('img')).toBeTruthy();
    expect(within(cards[0]).getByRole('button', { name: 'Trả ảnh 1 khỏi ô 1' })).toBeTruthy();
    fireEvent.click(within(cards[1]).getByRole('button', { name: 'Xóa ảnh khỏi ô #2' }));

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn để xem ảnh' }));
    expect(screen.queryByRole('region', { name: 'Ảnh đã chụp và ô khung' })).toBeNull();
    expect(container.querySelector('.pb-result-preview-col')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mở khay ảnh' }));
    expect(within(cards[1]).getByRole('button', { name: 'Chọn ô 2' })).toBeTruthy();
    await act(async () => fireEvent.click(within(cards[1]).getByRole('button', { name: 'Chọn ảnh 2' })));
    expect(within(cards[1]).getByRole('button', { name: 'Trả ảnh 2 khỏi ô 2' })).toBeTruthy();
  });

  it('keeps the four desktop thumbnails visible and assigns them in click order', async () => {
    const compose = vi.spyOn(composer, 'composePhotoBoothImage').mockResolvedValue({
      blob: new Blob(['png'], { type: 'image/png' }),
      width: 1200,
      height: 3600,
    });
    const photos = Array.from({ length: 4 }, (_, index) => `/capture-${index + 1}.png`);
    saveActivePhotoSession({ frame: sampleFrame, photos, slotAssignments: [null, null, null, null] });

    const { container } = mount('/photobooth/result');
    const tray = await screen.findByRole('group', { name: 'Các ảnh vừa chụp' });
    const cards = within(tray).getAllByRole('button');
    expect(cards).toHaveLength(4);
    expect(container.querySelector('.pb-slot-chip')).toBeNull();

    await act(async () => {
      for (const index of [2, 0, 3, 1]) fireEvent.click(cards[index]);
    });
    expect(compose).toHaveBeenLastCalledWith(
      expect.objectContaining({ photos: [photos[2], photos[0], photos[3], photos[1]] }),
    );
    expect(cards.map((card) => card.querySelector('img').getAttribute('src'))).toEqual(photos);
    expect(cards.map((card) => card.querySelector('.pb-captured-slot-badge').textContent.trim())).toEqual([
      'Ô #2', 'Ô #4', 'Ô #1', 'Ô #3',
    ]);

    await act(async () => {
      fireEvent.click(cards[0]);
      fireEvent.click(cards[0]);
    });
    expect(compose).toHaveBeenLastCalledWith(
      expect.objectContaining({ photos: [photos[2], photos[3], photos[1], photos[0]] }),
    );
    expect(JSON.parse(sessionStorage.getItem('myfcam_photobooth_active_session_v1')).slotAssignments).toEqual([
      2, 3, 1, 0,
    ]);
  });

  it('preserves guest photos on /photobooth/result and redirects to /login only when saving to account', async () => {
    vi.spyOn(photoboothService, 'getFrames').mockResolvedValue({
      items: [sampleFrame],
      meta: null,
    });
    vi.spyOn(photoboothService, 'completeSession').mockResolvedValue({
      id: 9,
      status: 'completed',
    });

    // Stub Canvas context in JSDOM so composePhotoBoothImage completes cleanly
    const mockCtx = {
      fillStyle: '',
      filter: 'none',
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,abc');
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
      cb(new Blob(['png'], { type: 'image/png' })),
    );
    const OrigImage = window.Image;
    class InstantImage {
      naturalWidth = 1200;
      naturalHeight = 900;
      width = 1200;
      height = 900;
      set src(_val) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    window.Image = InstantImage;

    saveActivePhotoSession({
      sessionId: 9,
      sessionToken: 'tok-abc',
      frame: sampleFrame,
      filterId: 'vintage',
      photos: [
        'data:image/jpeg;base64,1',
        'data:image/jpeg;base64,2',
        'data:image/jpeg;base64,3',
        'data:image/jpeg;base64,4',
      ],
    });

    try {
      mount('/photobooth/result');
      const saveBtn = await screen.findByRole('button', { name: /Đăng nhập để lưu vào tài khoản/ });
      await waitFor(() => expect(saveBtn.disabled).toBe(false));
      fireEvent.click(saveBtn);
      await waitFor(() => expect(window.location.pathname).toBe('/login'));
    } finally {
      window.Image = OrigImage;
    }
  });
});
