import { generateLevel } from './levelGenerator.js';

self.onmessage = ({ data }) => {
  const { id, request } = data;
  try {
    const { levelNumber, seed, difficultyLevel, customDims } = request;
    const level = generateLevel(levelNumber, seed, difficultyLevel, customDims);
    self.postMessage({ id, level });
  } catch (error) {
    self.postMessage({
      id,
      error: {
        name: error instanceof Error ? error.name : 'Error',
        message: error instanceof Error ? error.message : String(error),
      },
    });
  }
};
