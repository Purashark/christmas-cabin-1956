import * as THREE from 'three';
import type { PhotoItem } from '../types';
import { resolvePublicUrl } from '../utils/assetUrl';
import { isMobileDevice } from '../core/QualityPresets';

const DB_NAME = 'christmas_cabin_1956_db';
const DB_VERSION = 1;
const STORE_NAME = 'user_photos';
const HIDDEN_PRESETS_KEY = 'xmas1956_hidden_preset_photos_v1';
const MAX_TEXTURE_DIM = 1024;

/**
 * 👇 预置相册照片清单（复刻替换入口）
 * 将你自己的照片放进 `public/assets/photos/` 目录，然后在这里填好对应的文件名与宽高比即可：
 *   - 竖屏照片（如 3:4）：aspect 填 0.75
 *   - 横屏照片（如 4:3）：aspect 填 1.3333（16:9 可填 1.7778）
 *   - 正方形照片（1:1）：aspect 填 1
 * 建议单张图片压缩到 300 KB 以内（长边 1200px 左右），手机端加载更流畅。
 */
const PRESET_PHOTO_SPECS: Array<{ file: string; aspect: number; title?: string; caption?: string }> = [
  { file: 'memory_01.jpg', aspect: 0.75, title: '榆树街初雪夜', caption: 'Elm Street · 1956 冬夜示例明信片' },
  { file: 'memory_02.jpg', aspect: 0.75, title: '壁炉琥珀暖火', caption: 'Warm Oak Hearth · 冬夜示例明信片' },
  { file: 'memory_03.jpg', aspect: 0.75, title: '松枝星光圣诞树', caption: 'Evergreen Starlight · 冬夜示例明信片' },
  { file: 'memory_04.jpg', aspect: 0.75, title: '北境极光童话', caption: 'Northern Aurora · 冬夜示例明信片' },
  { file: 'memory_05.jpg', aspect: 0.75, title: '热可可与黑胶', caption: 'Cocoa & Vinyl · 冬夜示例明信片' },
  { file: 'memory_06.jpg', aspect: 1.3333, title: '专属冬夜记忆留白', caption: '可替换 public/assets/photos/ 中的照片' },
];

function buildPresetPhotos(): PhotoItem[] {
  const baseTs = Date.UTC(2025, 11, 24, 0, 0, 0);
  return PRESET_PHOTO_SPECS.map((sp, i) => {
    const num = String(i + 1).padStart(2, '0');
    return {
      id: `preset-memory-${num}`,
      title: sp.title ?? `冬夜珍藏记忆 #${num}`,
      caption: sp.caption ?? '冬夜珍藏记忆 · 已同步全场景',
      isDefault: true,
      createdAt: baseTs - i * 1000,
      dataUrl: resolvePublicUrl(`/assets/photos/${sp.file}`),
      aspect: sp.aspect,
    };
  });
}

type StoreListener = (photos: PhotoItem[]) => void;

export class PhotoStore {
  private db: IDBDatabase | null = null;
  private userPhotos: PhotoItem[] = [];
  private presetPhotos: PhotoItem[] = buildPresetPhotos();
  private hiddenPresetIds = new Set<string>();
  private listeners = new Set<StoreListener>();
  private textureCache = new Map<string, THREE.Texture>();
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    this.loadHiddenPresetIds();
    try {
      this.db = await this.openDb();
      this.userPhotos = await this.readAllFromDb();
    } catch {
      this.db = null;
      this.userPhotos = [];
    }
    this.notify();
  }

  private loadHiddenPresetIds(): void {
    try {
      const raw = window.localStorage.getItem(HIDDEN_PRESETS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === 'string') this.hiddenPresetIds.add(id);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private saveHiddenPresetIds(): void {
    try {
      if (this.hiddenPresetIds.size === 0) {
        window.localStorage.removeItem(HIDDEN_PRESETS_KEY);
      } else {
        window.localStorage.setItem(HIDDEN_PRESETS_KEY, JSON.stringify(Array.from(this.hiddenPresetIds)));
      }
    } catch {
      // Ignore storage errors
    }
  }

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  private readAllFromDb(): Promise<PhotoItem[]> {
    if (!this.db) return Promise.resolve([]);
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as PhotoItem[]) || [];
        rows.sort((a, b) => b.createdAt - a.createdAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  }

  private putToDb(item: PhotoItem): Promise<void> {
    if (!this.db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private deleteFromDb(id: string): Promise<void> {
    if (!this.db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private clearDb(): Promise<void> {
    if (!this.db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /**
   * Returns active photos for 3D frames, stockings, camera gallery space, and snow globe:
   * newly uploaded / Polaroid photos in IndexedDB first, followed by built-in keepsake memories.
   */
  getActivePhotos(): PhotoItem[] {
    const visiblePresets = this.presetPhotos.filter((p) => !this.hiddenPresetIds.has(p.id));
    return [...this.userPhotos, ...visiblePresets];
  }

  getUserPhotos(): PhotoItem[] {
    return [...this.userPhotos];
  }

  hasUserPhotos(): boolean {
    return this.userPhotos.length > 0 || this.hiddenPresetIds.size > 0;
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    listener(this.getActivePhotos());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const active = this.getActivePhotos();
    for (const listener of this.listeners) {
      listener(active);
    }
  }

  async addFiles(files: FileList | File[]): Promise<PhotoItem[]> {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    const added: PhotoItem[] = [];
    for (const file of list) {
      try {
        const compressed = await this.compressImageFile(file);
        const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 28) || '我的圣诞回忆';
        const item: PhotoItem = {
          id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          title: baseName,
          caption: '本地珍藏照片 · 自动同步至全场景',
          isDefault: false,
          createdAt: Date.now() + added.length,
          dataUrl: compressed.dataUrl,
          aspect: compressed.aspect,
        };
        await this.putToDb(item);
        this.userPhotos.unshift(item);
        added.push(item);
      } catch {
        // Skip unreadable image file gracefully
      }
    }
    if (added.length > 0) {
      this.notify();
    }
    return added;
  }

  /**
   * S8: Save a captured Polaroid image (dataUrl) with custom title & handwritten caption
   * directly into local IndexedDB so coffee-table frames, S7 tree globes, and 3D photo
   * spaces update immediately.
   */
  async addCapturedDataUrl(
    dataUrl: string,
    title: string,
    caption: string,
    fallbackAspect = 1
  ): Promise<PhotoItem> {
    const normalized = await this.normalizeDataUrl(dataUrl, fallbackAspect);
    const cleanTitle = title.trim().slice(0, 28) || '1956 拍立得留念';
    const cleanCaption = caption.trim().slice(0, 64) || '1956 平安夜实景冲印 · 已同步全场景';
    const item: PhotoItem = {
      id: `polaroid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: cleanTitle,
      caption: cleanCaption,
      isDefault: false,
      createdAt: Date.now(),
      dataUrl: normalized.dataUrl,
      aspect: normalized.aspect,
    };
    await this.putToDb(item);
    this.userPhotos.unshift(item);
    this.notify();
    return item;
  }

  private normalizeDataUrl(
    dataUrl: string,
    fallbackAspect: number
  ): Promise<{ dataUrl: string; aspect: number }> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onerror = () => resolve({ dataUrl, aspect: fallbackAspect });
      img.onload = () => {
        const longest = Math.max(img.width, img.height);
        const scale = longest > MAX_TEXTURE_DIM ? MAX_TEXTURE_DIM / longest : 1;
        const targetW = Math.max(64, Math.round(img.width * scale));
        const targetH = Math.max(64, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl, aspect: targetW / targetH });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', 0.9),
          aspect: targetW / targetH,
        });
      };
      img.src = dataUrl;
    });
  }

  async removePhoto(id: string): Promise<void> {
    const idx = this.userPhotos.findIndex((p) => p.id === id);
    if (idx !== -1) {
      this.userPhotos.splice(idx, 1);
      await this.deleteFromDb(id);
    } else if (this.presetPhotos.some((p) => p.id === id)) {
      this.hiddenPresetIds.add(id);
      this.saveHiddenPresetIds();
    } else {
      return;
    }
    const tex = this.textureCache.get(id);
    if (tex) {
      tex.dispose();
      this.textureCache.delete(id);
    }
    this.notify();
  }

  async resetToDefaults(): Promise<void> {
    for (const photo of this.userPhotos) {
      const tex = this.textureCache.get(photo.id);
      if (tex) {
        tex.dispose();
        this.textureCache.delete(photo.id);
      }
    }
    this.userPhotos = [];
    this.hiddenPresetIds.clear();
    this.saveHiddenPresetIds();
    await this.clearDb();
    this.notify();
  }

  getTexture(photo: PhotoItem): THREE.Texture {
    const existing = this.textureCache.get(photo.id);
    if (existing) return existing;

    const img = new Image();
    img.decoding = 'async';
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mobile = isMobileDevice();
    tex.anisotropy = mobile ? 1 : 4;
    tex.generateMipmaps = !mobile;
    tex.minFilter = mobile ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    img.onload = () => {
      tex.needsUpdate = true;
    };
    img.src = photo.dataUrl;
    this.textureCache.set(photo.id, tex);
    return tex;
  }

  private compressImageFile(file: File): Promise<{ dataUrl: string; aspect: number }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Image decode failed'));
        img.onload = () => {
          const longest = Math.max(img.width, img.height);
          const scale = longest > MAX_TEXTURE_DIM ? MAX_TEXTURE_DIM / longest : 1;
          const targetW = Math.max(64, Math.round(img.width * scale));
          const targetH = Math.max(64, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d')!;
          ctx.drawImage(img, 0, 0, targetW, targetH);
          resolve({
            dataUrl: canvas.toDataURL('image/jpeg', 0.86),
            aspect: targetW / targetH,
          });
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  dispose(): void {
    for (const tex of this.textureCache.values()) {
      tex.dispose();
    }
    this.textureCache.clear();
    this.listeners.clear();
  }
}
