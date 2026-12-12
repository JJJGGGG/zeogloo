import { SettingsProviders } from '@/test/providers';
import { render, screen } from '@testing-library/react-native';
import { isDisplayable, MessageBubble } from './message-bubble';

describe('isDisplayable', () => {
  it.each([
    [{ role: 'user', content: 'gasté mil' }, true],
    [{ role: 'assistant', content: 'Listo.' }, true],
    [{ role: 'assistant', content: '<think>razono</think>' }, false],
    [{ role: 'tool', content: 'ok' }, false],
    [{ role: 'system', content: 'SYSTEM' }, false],
  ] as const)('%p → %p', (message, shown) => {
    expect(isDisplayable(message)).toBe(shown);
  });
});

describe('MessageBubble', () => {
  // The text and the label must both hold the whole transcript: a bubble that shows less than the agent received
  // is a layout problem (SCRUM-37), not lost data.
  it('gives the whole transcript to the text and to the accessibility label', async () => {
    const transcript = 'Agrega un gasto de tres mil quinientos pesos en el almuerzo de hoy';

    await render(<MessageBubble message={{ role: 'user', content: transcript }} />, { wrapper: SettingsProviders });

    expect(screen.getByText(transcript)).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(`${transcript}$`))).toBeTruthy();
  });

  // Jest has no layout engine, so the next two tests only pin the fix for the clipped last word (SCRUM-37), which
  // was checked on a phone.
  it('breaks lines with the simple strategy', async () => {
    await render(<MessageBubble message={{ role: 'user', content: 'Agrega un gasto de tres mil' }} />, {
      wrapper: SettingsProviders,
    });

    expect(screen.getByText('Agrega un gasto de tres mil').props.textBreakStrategy).toBe('simple');
  });

  it('ends the text with a hair space, so a bubble sized a little too narrow does not wrap the last word', async () => {
    await render(<MessageBubble message={{ role: 'user', content: 'Añade un gasto' }} />, { wrapper: SettingsProviders });

    expect(screen.getByText('Añade un gasto').props.children).toBe('Añade un gasto\u200A');
  });

  it('shows nothing for a message without visible text', async () => {
    await render(<MessageBubble message={{ role: 'assistant', content: '<think>razono</think>' }} />, {
      wrapper: SettingsProviders,
    });

    expect(screen.toJSON()).toBeNull();
  });
});
