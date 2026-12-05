import { afterEach, describe, expect, it, vi } from 'vitest';
import { Setting } from 'obsidian';
import { App } from 'obsidian-test-mocks/obsidian';
import HrFoldStopPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { bindPro, resetPro, isPro, SPONSORS } from '../src/pro';
import { effectiveRuleOf, HrFoldStopSettingTab } from '../src/settings';
import manifest from '../manifest.json';

afterEach(() => resetPro());

describe('HrFoldStopPlugin', () => {
	it('loads with default settings against an in-memory vault', async () => {
		const app = App.createConfigured__({ files: { 'notes/a.md': '# Hello world' } });
		const plugin = new HrFoldStopPlugin(app as never, manifest as never);
		await plugin.loadSettings();
		expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
	});

	it('repairs bad saved settings', () => {
		expect(normalizeSettings({ enabled: 5 as never })).toEqual(DEFAULT_SETTINGS);
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
		expect(normalizeSettings([] as never)).toEqual(DEFAULT_SETTINGS);
		expect(normalizeSettings('corrupt' as never)).toEqual(DEFAULT_SETTINGS);
	});

	it('clears tracked state on onunload', () => {
		const app = App.createConfigured__({ files: { 'A.md': '# A' } });
		const plugin = new HrFoldStopPlugin(app as never, manifest as never);
		plugin.restoredNotes.add('A.md');
		plugin.onunload();
		expect(plugin.restoredNotes.size).toBe(0);
		expect(plugin.editorViews.size).toBe(0);
	});

	it('turns end markers on by default and keeps a saved off value', () => {
		expect(DEFAULT_SETTINGS.endMarkers).toBe(true);
		expect(normalizeSettings({ enabled: true }).endMarkers).toBe(true);
		expect(normalizeSettings({ endMarkers: false }).endMarkers).toBe(false);
		expect(normalizeSettings({ endMarkers: 'no' as never }).endMarkers).toBe(true);
	});

	it('passes the end marker setting to the editor', () => {
		const app = App.createConfigured__({ files: { 'A.md': '# A' } });
		const plugin = new HrFoldStopPlugin(app as never, manifest as never);
		expect(plugin.editorConfig('A.md').endMarkers).toBe(true);
		plugin.settings.endMarkers = false;
		expect(plugin.editorConfig('A.md').endMarkers).toBe(false);
	});
});

it('saved paid rules do not affect the free feature without a sponsor', () => {
 const settings = { ...DEFAULT_SETTINGS, folders: [{ folder: 'Archive', enabled: false }] };
 expect(effectiveRuleOf(settings)).toEqual({ vaultEnabled: true, folders: [], overrideProperty: '' });
 bindPro({ isPro: () => true, onChange: () => () => {} } as never);
 expect(effectiveRuleOf(settings).folders).toEqual(settings.folders);
 expect(effectiveRuleOf(settings).overrideProperty).toBe('fold-stop');
 resetPro();
 expect(isPro()).toBe(false);
 expect(effectiveRuleOf(settings).folders).toEqual([]);
});

it('uses the reference sponsor price and client', () => {
 expect(SPONSORS).toMatchObject({ clientId: 'Ov23lic5UPGPZqhBlBGg', minMonthlyUsd: 5, oneTimeUsd: 15, oneTimeMonths: 0, scope: 'read:user' });
});

it('free controls and paid controls are present in the settings definitions', () => {
 const app = App.createConfigured__({ files: { 'A.md': '# A' } });
 const plugin = new HrFoldStopPlugin(app as never, manifest as never);
 const tab = new HrFoldStopSettingTab(app as never, plugin);
 const names = tab.getSettingDefinitions().map(item => 'name' in item ? item.name : '');
 expect(names).toContain('Stop folds at horizontal rules');
 expect(names).toContain('Stop folds at end markers');
 expect(names.indexOf('Stop folds at end markers')).toBe(names.indexOf('Stop folds at horizontal rules') + 1);
 expect(names).toContain('Folder rules (Pro)');
 expect(names).toContain('Override property (Pro)');
});

it('updates the effective rule row after a folder path changes', () => {
 const app = App.createConfigured__({ files: { 'Archive/A.md': '# A' } });
 vi.spyOn(app.workspace, 'getActiveFile').mockReturnValue({ path: 'Archive/A.md' } as never);
 const plugin = new HrFoldStopPlugin(app as never, manifest as never);
 bindPro({ isPro: () => true, onChange: () => () => {} } as never);
 const tab = new HrFoldStopSettingTab(app as never, plugin);
 const definition = tab.getSettingDefinitions().find(item => 'name' in item && item.name === 'Effective rule (Pro)');
 const setting = new Setting(document.createElement('div'));
 if (!definition || !('render' in definition) || !definition.render) throw new Error('Missing effective rule row');
 const cleanup = definition.render(setting, {} as never);
 expect(setting.descEl.textContent).toContain('the vault toggle');
 plugin.settings.folders = [{ folder: 'Archive', enabled: false }];
 tab.refreshEffectiveRule();
 expect(setting.descEl.textContent).toContain('off');
 expect(setting.descEl.textContent).toContain('folder Archive');
 expect(setting.descEl.getAttribute('role')).toBe('status');
 expect(setting.descEl.getAttribute('aria-live')).toBe('polite');
 cleanup?.();
 vi.restoreAllMocks();
});

it('adds accessible aria-labels to folder rule and override settings controls', () => {
 const app = App.createConfigured__({ files: { 'Archive/A.md': '# A' } });
 const plugin = new HrFoldStopPlugin(app as never, manifest as never);
 plugin.settings.folders = [{ folder: 'Archive', enabled: true }];
 const tab = new HrFoldStopSettingTab(app as never, plugin);
 const defs = tab.getSettingDefinitions();

 const addRow = defs.find(item => 'name' in item && item.name === 'Folder rules (Pro)');
 const addSetting = new Setting(document.createElement('div'));
 if (!addRow || !('render' in addRow) || !addRow.render) throw new Error('Missing Folder rules row');
 addRow.render(addSetting, {} as never);
 expect(addSetting.controlEl.querySelector('button')?.getAttribute('aria-label')).toBe('Add folder rule');

 const folderRow = defs.find(item => 'name' in item && item.name === 'Folder 1 (Pro)');
 const folderSetting = new Setting(document.createElement('div'));
 if (!folderRow || !('render' in folderRow) || !folderRow.render) throw new Error('Missing Folder 1 row');
 folderRow.render(folderSetting, {} as never);
 expect(folderSetting.controlEl.querySelector('input')?.getAttribute('aria-label')).toBe('Folder 1 path');
 expect(folderSetting.controlEl.querySelector('[aria-label="Enable Fold Stop for folder 1"]')).not.toBeNull();
 expect(folderSetting.controlEl.querySelector('button')?.getAttribute('aria-label')).toBe('Remove folder 1 rule');

 const overrideRow = defs.find(item => 'name' in item && item.name === 'Override property (Pro)');
 const overrideSetting = new Setting(document.createElement('div'));
 if (!overrideRow || !('render' in overrideRow) || !overrideRow.render) throw new Error('Missing Override property row');
 overrideRow.render(overrideSetting, {} as never);
 expect(overrideSetting.controlEl.querySelector('input')?.getAttribute('aria-label')).toBe('Override property name');
});

it('handles processFrontMatter errors gracefully in toggleNoteOverride', async () => {
 const app = App.createConfigured__({ files: { 'Archive/Note.md': '# Note' } });
 const plugin = new HrFoldStopPlugin(app as never, manifest as never);
 const file = app.vault.getFileByPath('Archive/Note.md')!;
 bindPro({ isPro: () => true, onChange: () => () => {} } as never);
 vi.spyOn(app.fileManager, 'processFrontMatter').mockRejectedValue(new Error('Invalid YAML'));
 expect(await plugin.toggleNoteOverride(file as never)).toBeNull();
 vi.restoreAllMocks();
});

it('trims overrideProperty in noteOverrideFor and deduplicates normalized folder rules in toggleFolderRule', async () => {
 const app = App.createConfigured__({ files: { 'Archive/Note.md': '---\nfold-stop: false\n---\n# Note' } });
 const plugin = new HrFoldStopPlugin(app as never, manifest as never);
 bindPro({ isPro: () => true, onChange: () => () => {} } as never);
 vi.spyOn(app.metadataCache, 'getFileCache').mockReturnValue({ frontmatter: { 'fold-stop': false } } as never);

 plugin.settings.overrideProperty = '  fold-stop  ';
 expect(plugin.noteOverrideFor('Archive/Note.md')).toBe(false);

 plugin.settings.folders = [{ folder: '/Archive//', enabled: true }];
 expect(await plugin.toggleFolderRule('Archive\\')).toBe(false);
 expect(plugin.settings.folders).toEqual([{ folder: 'Archive', enabled: false }]);
 expect(await plugin.toggleFolderRule('///')).toBeNull();
 vi.restoreAllMocks();
});
