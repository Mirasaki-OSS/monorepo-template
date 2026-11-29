'use client';

import type {
	Column,
	Option,
	RowData,
} from '@md-oss/admin-ui/types/data-table';
import { Badge } from '@md-oss/design-system/components/ui/badge';
import { Button } from '@md-oss/design-system/components/ui/button';
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	CommandSeparator,
} from '@md-oss/design-system/components/ui/command';
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from '@md-oss/design-system/components/ui/popover';
import { Separator } from '@md-oss/design-system/components/ui/separator';
import { cn } from '@md-oss/design-system/lib/utils';
import { Check, PlusCircle, XCircle } from 'lucide-react';
import * as React from 'react';

interface DataTableFacetedFilterProps<TData extends RowData, TValue> {
	column?: Column<TData, TValue>;
	title?: string;
	options: Option[];
	multiple?: boolean;
}

export function DataTableFacetedFilter<TData extends RowData, TValue>({
	column,
	title,
	options,
	multiple,
}: DataTableFacetedFilterProps<TData, TValue>) {
	const [open, setOpen] = React.useState(false);

	const columnFilterValue = column?.getFilterValue();
	const selectedValues = new Set(
		Array.isArray(columnFilterValue) ? columnFilterValue : []
	);

	const onItemSelect = React.useCallback(
		(option: Option, isSelected: boolean) => {
			if (!column) return;

			if (multiple) {
				const newSelectedValues = new Set(selectedValues);
				if (isSelected) {
					newSelectedValues.delete(option.value);
				} else {
					newSelectedValues.add(option.value);
				}
				const filterValues = Array.from(newSelectedValues);
				column.setFilterValue(filterValues.length ? filterValues : undefined);
			} else {
				column.setFilterValue(isSelected ? undefined : [option.value]);
				setOpen(false);
			}
		},
		[column, multiple, selectedValues]
	);

	const onReset = React.useCallback(() => {
		column?.setFilterValue(undefined);
	}, [column]);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<div className="relative inline-flex">
				{selectedValues.size > 0 && (
					<button
						type="button"
						aria-label={`Clear ${title} filter`}
						className="absolute inset-s-2.5 top-1/2 z-10 -translate-y-1/2 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
						onClick={onReset}
					>
						<XCircle className="size-4" />
					</button>
				)}
				<PopoverTrigger asChild>
					<Button
						variant="outline"
						size="sm"
						className={cn(
							'border-dashed font-normal',
							selectedValues.size > 0 && 'ps-8'
						)}
					>
						{selectedValues.size === 0 && <PlusCircle />}
						{title}
						{selectedValues?.size > 0 && (
							<>
								<Separator
									orientation="vertical"
									className="mx-0.5 data-[orientation=vertical]:h-4"
								/>
								<Badge
									variant="secondary"
									className="rounded-sm px-1 font-normal lg:hidden"
								>
									{selectedValues.size}
								</Badge>
								<div className="hidden items-center gap-1 lg:flex">
									{selectedValues.size > 2 ? (
										<Badge
											variant="secondary"
											className="rounded-sm px-1 font-normal"
										>
											{selectedValues.size} selected
										</Badge>
									) : (
										options
											.filter((option) => selectedValues.has(option.value))
											.map((option) => (
												<Badge
													variant="secondary"
													key={option.value}
													className="rounded-sm px-1 font-normal"
												>
													{option.label}
												</Badge>
											))
									)}
								</div>
							</>
						)}
					</Button>
				</PopoverTrigger>
			</div>
			<PopoverContent className="w-50 p-0" align="start">
				<Command>
					<CommandInput placeholder={title} />
					<CommandList className="max-h-full">
						<CommandEmpty>No results found.</CommandEmpty>
						<CommandGroup className="max-h-75 scroll-py-1 overflow-y-auto overflow-x-hidden">
							{options.map((option) => {
								const isSelected = selectedValues.has(option.value);

								return (
									<CommandItem
										key={option.value}
										onSelect={() => onItemSelect(option, isSelected)}
									>
										<div
											className={cn(
												'flex size-4 items-center justify-center rounded-sm border border-primary',
												isSelected
													? 'bg-primary'
													: 'opacity-50 [&_svg]:invisible'
											)}
										>
											<Check />
										</div>
										{option.icon && <option.icon />}
										<span className="truncate">{option.label}</span>
										{option.count && (
											<span className="ms-auto font-mono text-xs">
												{option.count}
											</span>
										)}
									</CommandItem>
								);
							})}
						</CommandGroup>
						{selectedValues.size > 0 && (
							<>
								<CommandSeparator />
								<CommandGroup>
									<CommandItem
										onSelect={() => onReset()}
										className="justify-center text-center"
									>
										Clear filters
									</CommandItem>
								</CommandGroup>
							</>
						)}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
