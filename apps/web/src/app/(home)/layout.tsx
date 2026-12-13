import { AmbientBlobField } from '@md-oss/design-system/components/animated/ambient-blob';
import { WithPageContainer } from '@md-oss/design-system/components/sections/page-container';
import { InlineCode } from '@md-oss/design-system/components/ui/inline-code';
import { cn } from '@md-oss/design-system/lib/utils';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import {
  NavbarMenu,
  NavbarMenuContent,
  NavbarMenuLink,
  NavbarMenuTrigger,
} from 'fumadocs-ui/layouts/home/navbar';
import { BookIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppUserButton } from '@/components/user-button';
import { getWorkspaceDocsNavigation } from '@/lib/docs-navigation';
import { baseOptions } from '@/lib/layout.shared';
import { source } from '@/lib/source';

// Note: Changes should potentially be applied to the no-docs layout as well:
// scripts/bash/template/no-docs-home-layout.txt

type LayoutNavMenuItemProps = {
  className?: string;
  href: string;
  title: ReactNode;
  description: ReactNode;
  Icon?: LucideIcon;
};

const LayoutNavMenuItem = ({
  href,
  title,
  description,
  ...props
}: LayoutNavMenuItemProps) => {
  return (
    <NavbarMenuLink href={href} className={cn(props.className)}>
      <span className="flex items-center gap-1.5">
        <span className="p-1 bg-gray-50 dark:bg-gray-800 border rounded w-min shrink-0 h-full inline-flex items-center">
          {props.Icon && <props.Icon className="shrink-0" size={16} />}
        </span>
        <span>{title}</span>
      </span>
      <span className="text-muted-foreground text-sm">{description}</span>
    </NavbarMenuLink>
  );
};

function WorkspaceDocsLinks({
  groups,
}: {
  groups: ReturnType<typeof getWorkspaceDocsNavigation>;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-4">
      {groups.map((group) => (
        <section
          key={group.title}
          aria-label={group.title}
          className={cn(group.title === 'Vendor' && 'sm:col-span-2')}
        >
          <h3 className="mb-1 px-2 text-sm font-semibold text-muted-foreground">
            {group.title}
          </h3>
          <div
            className={cn(
              'grid gap-1',
              group.title === 'Vendor' && 'sm:grid-cols-2'
            )}
          >
            {group.entries.map((entry) => (
              <NavbarMenuLink
                key={entry.url}
                href={entry.url}
                className="flex-row items-center gap-2 border-0 bg-transparent p-2 text-sm [&_svg]:size-4"
              >
                {entry.icon}
                <span>{entry.title}</span>
              </NavbarMenuLink>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function Layout({ children }: LayoutProps<'/'>) {
  const ChildrenWithContainer = WithPageContainer(() => <>{children}</>);
  const docsGroups = getWorkspaceDocsNavigation(
    source.getPages(),
    source.getPageTree()
  );
  return (
    <HomeLayout
      {...baseOptions()}
      githubUrl={undefined}
      links={[
        {
          icon: <BookIcon />,
          text: 'Blog',
          url: '/blog',
          on: 'all',
          type: 'main',
          active: 'nested-url',
        },
        {
          type: 'custom',
          on: 'menu',
          children: (
            <details>
              <summary className="cursor-pointer py-1.5">Docs</summary>
              <div className="max-h-[55svh] overflow-y-auto">
                <NavbarMenuLink
                  href="/docs/guides/getting-started"
                  className="mb-2 border-0 bg-transparent p-2 text-sm"
                >
                  Getting Started
                </NavbarMenuLink>
                <WorkspaceDocsLinks groups={docsGroups} />
              </div>
            </details>
          ),
        },
        {
          type: 'custom',
          on: 'nav', // only displayed on navbar, not mobile menu
          children: (
            <NavbarMenu>
              <NavbarMenuTrigger asChild>
                <Link href="/docs/guides/getting-started">Docs</Link>
              </NavbarMenuTrigger>
              <NavbarMenuContent className="block">
                <LayoutNavMenuItem
                  href="/docs/guides/getting-started"
                  title="Getting Started"
                  description={
                    <>
                      Learn how to get started on your own project using{' '}
                      <InlineCode className="whitespace-nowrap">
                        @md-oss/monorepo-template
                      </InlineCode>
                      .
                    </>
                  }
                  Icon={BookIcon}
                />
                <div className="mt-4">
                  <WorkspaceDocsLinks groups={docsGroups} />
                </div>
              </NavbarMenuContent>
            </NavbarMenu>
          ),
        },
        {
          type: 'custom',
          children: <AppUserButton size="icon" />,
          secondary: true,
          on: 'all',
        },
      ]}
    >
      <ChildrenWithContainer />
      <AmbientBlobField />
    </HomeLayout>
  );
}
