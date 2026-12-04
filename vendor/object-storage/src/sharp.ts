import sharp, { type FormatEnum, type Sharp } from 'sharp';

export type OptimizeOptions = {
	resizeImageWidth: number;
	resizeImageHeight: number;
	optimizeImageExtension: keyof FormatEnum;
	optimizeImageQuality: number;
};

export type ImageSize = 'original' | 'thumbnail' | 'small' | 'medium' | 'large';

export const imageSizes: ImageSize[] = [
	'original',
	'thumbnail',
	'small',
	'medium',
	'large',
];

export const imageSizesWithoutOriginal: ImageSize[] = imageSizes.filter(
	(size) => size !== 'original'
);

export type ImageSizeMap = Record<ImageSize, Buffer>;

export const imageSizeFactorMapping: Record<ImageSize, number> = {
	thumbnail: 0.25,
	small: 0.4,
	medium: 0.6,
	large: 0.8,
	original: 1,
};

// biome-ignore lint/complexity/noStaticOnlyClass: We prefer explicit namespace
export class SharpTransformer {
	/**
	 * Optimize an image buffer according to the specified options.
	 * @param buffer The image buffer to optimize.
	 * @param options The optimization options including resize dimensions, format, and quality.
	 * @returns A Sharp instance with the applied optimizations.
	 */
	static optimize(
		buffer: Buffer<ArrayBufferLike>,
		options: OptimizeOptions
	): Sharp {
		return sharp(buffer)
			.rotate()
			.resize(options.resizeImageWidth, options.resizeImageHeight, {
				fit: 'inside',
				withoutEnlargement: true,
			})
			.toFormat(options.optimizeImageExtension, {
				quality: options.optimizeImageQuality,
			});
	}

	/**
	 * Generate resized versions of the original image for each defined image size.
	 * @param original The original image with its width, height, and buffer.
	 * @returns A map of image sizes to their corresponding resized buffers.
	 * @throws If an error occurs during image processing.
	 */
	static async generateSizes(original: {
		width: number;
		height: number;
		buffer: Buffer;
	}): Promise<ImageSizeMap> {
		const { width, height, buffer } = original;
		const sizes = { original: buffer } as ImageSizeMap;

		for (const size of imageSizesWithoutOriginal) {
			const factor = imageSizeFactorMapping[size];
			const sizeWidth = Math.min(Math.round(width * factor), width);
			const sizeHeight = Math.min(Math.round(height * factor), height);

			const resizedSharp = sharp(buffer).clone().resize(sizeWidth, sizeHeight, {
				fit: 'inside',
				withoutEnlargement: true,
			});

			sizes[size] = await resizedSharp.toBuffer();
		}

		return sizes;
	}

	/**
	 * Generate a low-resolution blur version of the image as a data URL.
	 * @param buffer The image buffer to generate a blur data URL from.
	 * @returns A promise that resolves to the blur data URL as a string.
	 * @throws If an error occurs during image processing.
	 */
	static generateBlurDataUrl = async (
		buffer: Buffer,
		options?: {
			/** @default 10 */
			width?: number;
			/** @default 30 */
			quality?: number;
			/** If true, only return the base64 string without the data URL prefix. */
			base64Only?: boolean;
		}
	): Promise<string> => {
		const imageBuffer = await sharp(buffer)
			.resize({ width: options?.width ?? 10 })
			.toFormat('webp', { quality: options?.quality ?? 30 })
			.toBuffer();

		if (options?.base64Only) {
			return imageBuffer.toString('base64');
		}

		return `data:image/webp;base64,${imageBuffer.toString('base64')}`;
	};
}
