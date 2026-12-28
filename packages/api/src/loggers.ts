import { createLogger, logger as rootLogger } from '@md-oss/observability';

const frontendErrorReportLogger = createLogger({
	name: 'frontend-error-report',
	childFor: rootLogger.child({
		service: 'frontend',
		component: 'error-reporting',
	}),
});

export { frontendErrorReportLogger };
