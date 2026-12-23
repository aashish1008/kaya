import { fitLongEdge } from './image';

describe('photo size', () => {
  it('scales the long edge down to 1080 px, keeping the shape', () => {
    expect(fitLongEdge(3024, 4032)).toEqual({ width: 810, height: 1080 });
    expect(fitLongEdge(4032, 3024)).toEqual({ width: 1080, height: 810 });
  });
  it('never scales up a small photo', () => {
    expect(fitLongEdge(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
