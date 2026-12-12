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

  it('shows nothing for a message without visible text', async () => {
    await render(<MessageBubble message={{ role: 'assistant', content: '<think>razono</think>' }} />, {
      wrapper: SettingsProviders,
    });

    expect(screen.toJSON()).toBeNull();
  });
});
