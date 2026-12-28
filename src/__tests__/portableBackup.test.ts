import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFreshFormalStudyState } from '../data/seedData';
import { pullStateFromCloud } from '../services/cloudSync';
import { desktopBridge } from '../services/desktopBridge';
import { exportStateToJson, parseImportedStateJson } from '../services/storage';

function profile(label: string) {
  const state = createFreshFormalStudyState();
  Object.assign(state.aiConfig, {
    geminiApiKey: label + '-gemini',
    openaiApiKey: label + '-openai',
    openaiBaseUrl: 'https://' + label + '.invalid/v1',
    geminiCliCommand: label + '-command',
    lastErrorMessage: label + '-diagnostic',
  });
  Object.assign(state.cloudSyncConfig, {
    provider: 'github_gist',
    githubToken: label + '-token',
    gistId: 'bfc01234',
    webdavUrl: 'https://' + label + '.invalid/dav',
    webdavUsername: label + '-user',
    webdavPassword: label + '-password',
  });
  state.webhookConfig.enabled = true;
  state.webhookConfig.webhookUrl = 'https://' + label + '.invalid/hook';
  state.localVaultPath = label + '-folder';
  return state;
}

afterEach(() => vi.restoreAllMocks());

describe('Portable learning backups', () => {
  it('leaves device settings and diagnostics out of JSON without modifying the source', () => {
    const state = profile('private-device');
    state.studentProfile.streakDays = 12;
    const json = exportStateToJson(state);
    expect(json.includes('private-device')).toBe(false);
    expect(JSON.parse(json).studentProfile.streakDays).toBe(12);
    expect(state).toMatchObject({ aiConfig: { geminiApiKey: 'private-device-gemini' } });
  });

  it('removes service errors and legacy credentials even inside historical records', () => {
    const state = profile('local');
    const legacy = {
      ...state,
      geminiApiKey: 'secret-from-old-settings',
      examReports: [{
        attribution: { engine: 'builtin', model: 'offline', fallbackReason: 'API key secret-in-error rejected' },
        aiSummary: '下次先检查单位',
      }],
      activeQuiz: {
        answers: { q1: {
          imageDataUrl: 'data:image/png;base64,AAAA',
          attribution: { rawErrorSnippet: 'secret-from-response', fallbackReason: 'secret-from-endpoint' },
        } },
      },
    };
    const imported = parseImportedStateJson(JSON.stringify(legacy), state).state!;
    expect(JSON.stringify(imported)).not.toContain('secret-');
    // An on-device archive can predate the new import protections.
    const exported = exportStateToJson(Object.assign(state, legacy));
    expect(exported).not.toContain('secret-');
    expect(JSON.parse(exported)).toMatchObject({
      examReports: [{ aiSummary: '下次先检查单位', attribution: { engine: 'builtin', model: 'offline' } }],
      activeQuiz: { answers: { q1: { imageDataUrl: 'data:image/png;base64,AAAA' } } },
    });
  });

  it.each([1, 2, 3, 4])('keeps this device’s complete service configurations on v%i import', (version) => {
    const source = profile('other-device');
    source.studentProfile.streakDays = 7;
    const current = profile('this-device');
    const raw = JSON.stringify({ ...source, version });
    const imported = parseImportedStateJson(raw, current).state!;
    expect(imported.studentProfile.streakDays).toBe(7);
    expect(imported.aiConfig).toEqual(current.aiConfig);
    expect(imported.cloudSyncConfig).toEqual(current.cloudSyncConfig);
    expect(imported.webhookConfig.webhookUrl).toBe(current.webhookConfig.webhookUrl);
    expect(imported.webhookConfig.enabled).toBe(false);
    expect(imported.localVaultPath).toBe(current.localVaultPath);
    expect(JSON.stringify(parseImportedStateJson(raw).state).includes('other-device')).toBe(false);
  });

  it('never sends the Gist token or a second request to a foreign raw file host', async () => {
    const request = vi.spyOn(desktopBridge, 'cloudSyncRequest').mockResolvedValue({
      ok: true, status: 200, message: '',
      bodyText: JSON.stringify({ files: { backup: {
        truncated: true, raw_url: 'https://gist.githubusercontent.com.example.invalid/data',
      } } }),
    });
    const result = await pullStateFromCloud(profile('test').cloudSyncConfig);
    expect(request).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(false);
  });

  it('retrieves a truncated backup from the official raw host without forwarding the API token', async () => {
    const request = vi.spyOn(desktopBridge, 'cloudSyncRequest').mockResolvedValueOnce({
      ok: true, status: 200, message: '',
      bodyText: JSON.stringify({ files: { backup: {
        truncated: true, raw_url: 'https://gist.githubusercontent.com/test/bfc01234/raw/data.json',
      } } }),
    }).mockResolvedValueOnce({ ok: true, status: 200, message: '', bodyText: '{"version":4}' });
    const result = await pullStateFromCloud(profile('test').cloudSyncConfig);
    expect(result.rawJson).toBe('{"version":4}');
    expect(request.mock.calls[0][0].headers?.Authorization).toBe('Bearer test-token');
    expect(request.mock.calls[1][0].headers?.Authorization).toBeUndefined();
  });
});
