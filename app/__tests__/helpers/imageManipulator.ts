export const SaveFormat = { JPEG: 'jpeg' };

export const ImageManipulator = {
  manipulate: jest.fn((uri: string) => {
    const context = {
      resize: jest.fn(() => context),
      renderAsync: async () => ({
        saveAsync: async () => ({ uri: `reducida:${uri}` }),
      }),
    };
    return context;
  }),
};
