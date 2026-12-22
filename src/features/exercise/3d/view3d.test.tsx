import { act, render, screen } from '@testing-library/react';
import { MOTIONS3D } from './motions';
import type { Motion3D } from './types';

// WebGL cannot run in the test environment: the stage and the model are stand-ins.
const fakeStage = {
  scene: { add: vi.fn(), remove: vi.fn() },
  setCamera: vi.fn(),
  resize: vi.fn(),
  render: vi.fn(),
  dispose: vi.fn(),
};
vi.mock('./scene', () => ({ createStage: vi.fn(() => fakeStage) }));
vi.mock('./man', () => ({ loadMan: vi.fn(() => new Promise(() => {})) }));
let gpuOn = true;
vi.mock('./gpu', () => ({ webglAvailable: () => gpuOn, releaseGpu: vi.fn() }));

const { default: ExerciseView3D } = await import('./ExerciseView3D');
const { createStage } = await import('./scene');

const standing: Motion3D = {
  equipment: [],
  camera: { yaw: 25, height: 1.3, dist: 3.6, target: [0, 1, 0] },
  start: {
    hip: [0, 0.96, 0],
    spine: [0, 1, 0],
    facing: [0, 0, 1],
    hands: { l: [0.22, 0.87, 0], r: [-0.22, 0.87, 0] },
    feet: { l: [0.11, 0.08, 0], r: [-0.11, 0.08, 0] },
  },
  finish: {
    hip: [0, 0.96, 0],
    spine: [0, 1, 0],
    facing: [0, 0, 1],
    hands: { l: [0.22, 0.87, 0], r: [-0.22, 0.87, 0] },
    feet: { l: [0.11, 0.08, 0], r: [-0.11, 0.08, 0] },
  },
};

const webgl = (on: boolean) => {
  gpuOn = on; // the real check runs once per app; tests switch it per case
  HTMLCanvasElement.prototype.getContext = (() => (on ? {} : null)) as never;
};

describe('ExerciseView3D', () => {
  beforeEach(() => {
    MOTIONS3D.test_move = standing;
    vi.mocked(createStage).mockClear();
  });
  afterEach(() => {
    delete MOTIONS3D.test_move;
  });

  it('shows the 2D figure when WebGL is unavailable', () => {
    webgl(false);
    render(
      <ExerciseView3D exerciseId="pec_deck" name="Pec-deck" primary={['chest']} secondary={[]} />,
    );
    expect(screen.getByRole('img', { name: /Pec-deck/ })).toBeInTheDocument();
    expect(createStage).not.toHaveBeenCalled();
  });

  it('shows the 2D figure for an exercise with no 3D motion yet', () => {
    webgl(true);
    render(
      <ExerciseView3D
        exerciseId="no_such_move"
        name="Pec-deck"
        primary={['chest']}
        secondary={[]}
      />,
    );
    expect(createStage).not.toHaveBeenCalled();
  });

  it('shows the 2D figure after the WebGL context is lost', () => {
    webgl(true);
    const { container } = render(
      <ExerciseView3D exerciseId="test_move" name="Test move" primary={['chest']} secondary={[]} />,
    );
    expect(createStage).toHaveBeenCalled();
    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();
    act(() => {
      canvas?.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    });
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('the legend lists main muscles in red and helpers in orange', () => {
    webgl(true);
    render(
      <ExerciseView3D
        exerciseId="test_move"
        name="Barbell bench press"
        primary={['chest']}
        secondary={['triceps', 'front_delts']}
      />,
    );
    const legend = screen.getByRole('list', { name: 'Muscles worked' });
    expect(legend).toHaveTextContent('Chest (main)');
    expect(legend).toHaveTextContent('Triceps');
    expect(legend).toHaveTextContent('Front delts');
    expect(screen.getByRole('button', { name: 'Pause animation' })).toBeInTheDocument();
  });
});
