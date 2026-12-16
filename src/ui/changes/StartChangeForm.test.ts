import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StartChangeForm, type StartChangeFormProps } from './StartChangeForm';

const base: StartChangeFormProps = { createChange: () => Promise.resolve(null), busy: false, error: null, onCreated: () => undefined };
const render = (over: Partial<StartChangeFormProps> = {}) => renderToStaticMarkup(createElement(StartChangeForm, { ...base, ...over }));

describe('StartChangeForm', () => {
  it('shows the fields every entry point uses, with the prefill already in them', () => {
    const html = render({ prefill: { title: 'Retire the legacy CRM', description: 'It is out of support', intent: 'propose' } });
    expect(html).toContain('value="Retire the legacy CRM"');
    expect(html).toContain('It is out of support');
    expect(html).toContain('Why');
    expect(html).toContain('Record — something already happened');
    expect(html).toContain('Propose — something is planned');
    expect(html).toContain('Target date');
    expect(html).toContain('Create change');
  });

  it('defaults the intent when the entry point names none, and needs no date for a correction', () => {
    const propose = render();
    expect(propose).toContain('Target date');
    const correct = render({ prefill: { intent: 'correct' } });
    expect(correct).not.toContain('Target date');
    expect(correct).not.toContain('Delivered date');
    expect(correct).toContain('Correct — the record was wrong');
  });

  it('uses the entry point\'s own submit label and offers Cancel only where it is given', () => {
    const picker = render({ submitLabel: 'Create & continue', onCancel: () => undefined });
    expect(picker).toContain('Create &amp; continue');
    expect(picker).toContain('Cancel');
    expect(render()).not.toContain('Cancel');
  });

  it('says the error it was given', () => {
    expect(render({ error: 'Could not start this change.' })).toContain('Could not start this change.');
  });

  it('labels every field and puts the start options under the fields, before Create change', () => {
    const html = render({ startOptions: createElement('button', { type: 'button' }, 'Retire a system') });
    expect(html).toContain('>Title<');
    expect(html).toContain('>Description<');
    expect(html).toContain('>Why<');
    expect(html.indexOf('>Title<')).toBeLessThan(html.indexOf('Retire a system'));
    expect(html.indexOf('Retire a system')).toBeLessThan(html.indexOf('Create change'));
  });

  it('keeps start options mounted while Draft with AI hides the fields and submit', () => {
    const html = render({ fieldsVisible: false, startOptions: createElement('button', { type: 'button' }, 'Generate draft') });
    expect(html).toContain('Generate draft');
    expect(html).not.toContain('>Title<');
    expect(html).not.toContain('Create change');
  });
});
