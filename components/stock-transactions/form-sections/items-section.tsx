"use client";

import React from "react";
import { Plus, Trash2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from "@/components/ui/command";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

interface ItemsSectionProps {
  form: any;
  fields: any[];
  addItem: () => void;
  removeItem: (index: number) => void;
  watchedTransactionType: string | undefined;
  isAutoFilledFromPart: boolean;
  isNewPart: Record<number, boolean>;
  togglePartMode: (index: number) => void;
  existingCategories: string[];
  toggleNewCategoryInput: (index: number) => void;
  showNewCategoryInput: Record<number, boolean>;
  handleAddNewCategory: (index: number, categoryName: string) => void;
  partSearchOpen: Record<number, boolean>;
  setPartSearchOpen: React.Dispatch<React.SetStateAction<Record<number, boolean>>>;
  filteredParts: any[];
  handlePartSelect: (index: number, part: any) => void;
  handleQuantityChange: (index: number, quantity: number) => void;
  handleUnitCostChange: (index: number, unitCost: number) => void;
  totalAmount: number;
  /** Which catalogue the picker offers. Optional so existing callers are unaffected. */
  partSource?: 'fmms' | 'sap';
  setPartSource?: (source: 'fmms' | 'sap') => void;
  /** SAP part search — server-side, so the whole catalogue stays findable past the page cap. */
  partSearch?: string;
  setPartSearch?: (value: string) => void;
  sapAvailable?: boolean;
}

export function ItemsSection({
  form,
  fields,
  addItem,
  removeItem,
  watchedTransactionType,
  isAutoFilledFromPart,
  isNewPart,
  togglePartMode,
  existingCategories,
  toggleNewCategoryInput,
  showNewCategoryInput,
  handleAddNewCategory,
  partSearchOpen,
  setPartSearchOpen,
  filteredParts,
  handlePartSelect,
  handleQuantityChange,
  handleUnitCostChange,
  totalAmount,
  partSource = 'fmms',
  setPartSource,
  partSearch = '',
  setPartSearch,
  sapAvailable = false,
}: ItemsSectionProps) {
  return (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Items</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">Select parts for this transaction</p>
            </div>
            <div className="flex items-center gap-2">
              {/* Part source. Only offered when the server reports SAP is switched on, so a
                  deployment without SAP shows exactly the form it shows today. Changing it clears
                  the items, because a transaction is one source or the other — never both. */}
              {sapAvailable && (
                <Select
                  value={partSource}
                  onValueChange={(value) => setPartSource?.(value as 'fmms' | 'sap')}
                >
                  <SelectTrigger className="h-8 w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fmms">FMMS parts</SelectItem>
                    <SelectItem value="sap">SAP parts</SelectItem>
                  </SelectContent>
                </Select>
              )}
              <Button type="button" onClick={addItem} size="sm">
                <Plus className="h-4 w-4 mr-2" />
                Add Item
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {/* Info Banner for Receipt Transactions — FMMS parts only. Its whole message is about
                adding new parts, which SAP mode cannot do. */}
            {watchedTransactionType === 'receipt' && partSource !== 'sap' && (
              <div className="mb-4 p-4 bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-lg">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 mt-0.5">
                    <svg className="h-5 w-5 text-green-600 dark:text-green-400" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold text-green-900 dark:text-green-100 mb-1">
                      Receipt Transaction Mode
                    </h4>
                    <p className="text-sm text-green-800 dark:text-green-200">
                      For receipt transactions, you can either <strong>add new parts</strong> (that don't exist in your inventory yet) or <strong>select existing parts</strong> to increase their stock. Use the toggle button on each item to switch between modes.
                    </p>
                  </div>
                </div>
              </div>
            )}
            
            {/* Info Banner for Issue Transactions */}
            {/* Auto-fill banners are FMMS-only: procurement details are copied from an FMMS part
                record, and a SAP row has none — nothing auto-fills, so promising it is a lie. */}
            {watchedTransactionType === 'issue' && partSource !== 'sap' && !isAutoFilledFromPart && (
              <div className="mb-4 p-4 bg-teal-50 dark:bg-teal-950 border border-teal-200 dark:border-teal-800 rounded-lg">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 mt-0.5">
                    <svg className="h-5 w-5 text-teal-600 dark:text-teal-400" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold text-teal-900 dark:text-teal-100 mb-1">
                      Smart Auto-Fill Enabled
                    </h4>
                    <p className="text-sm text-teal-800 dark:text-teal-200">
                      When you select your first part, procurement details (Material Code, PO Number, Vendor Name, and Vendor Contact) will automatically fill from the part's information. You can still edit these fields manually if needed.
                    </p>
                  </div>
                </div>
              </div>
            )}
            
            {watchedTransactionType === 'issue' && partSource !== 'sap' && isAutoFilledFromPart && (
              <div className="mb-4 p-3 bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-lg">
                <div className="flex items-center gap-2 text-sm text-green-800 dark:text-green-200">
                  <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <span className="font-medium">Procurement fields auto-filled from part data</span>
                </div>
              </div>
            )}
            
            {/* Display root array errors if Zod catches complex rules that don't bind to individual fields */}
            {form.formState.errors.items?.message && !Array.isArray(form.formState.errors.items) && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm font-medium text-red-600">
                  ⚠️ {form.formState.errors.items.message as React.ReactNode}
                </p>
              </div>
            )}
            
            {fields.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p>No items added yet. Click "Add Item" to get started.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {fields.map((field, index) => (
                  <Card key={field.id} className="p-4">
                    {/* Header with toggle for receipt transactions.
                        Never in SAP mode: a SAP item must come from the SAP mirror, and FMMS does not
                        create material master in SAP (Annexure E §12). Offering "Switch to New" there
                        produced an item with no sapMaterial that the server then rejected at save. */}
                    {watchedTransactionType === 'receipt' && partSource !== 'sap' && (
                      <div className="flex items-center justify-between mb-4 pb-2 border-b">
                        <span className="text-sm font-medium">Item #{index + 1}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">
                            {isNewPart[index] ? 'Adding New Part' : 'Selecting Existing Part'}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => togglePartMode(index)}
                            className="text-xs"
                          >
                            {isNewPart[index] ? '📦 Switch to Existing' : '➕ Switch to New'}
                          </Button>
                        </div>
                      </div>
                    )}
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      {/* Conditional Part Selection/Creation */}
                      {watchedTransactionType === 'receipt' && partSource !== 'sap' && isNewPart[index] ? (
                        // NEW PART CREATION FIELDS FOR RECEIPT TRANSACTIONS
                        <>
                          {/* Part Number */}
            <FormField
              control={form.control}
                            name={`items.${index}.partNumber`}
              render={({ field }) => (
                <FormItem>
                                <FormLabel>Part Number *</FormLabel>
                  <FormControl>
                                  <Input placeholder="Enter part number" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

                          {/* Part Name */}
                          <FormField
                            control={form.control}
                            name={`items.${index}.partName`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Part Name *</FormLabel>
                                <FormControl>
                                  <Input placeholder="Enter part name" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          {/* SKU */}
                          <FormField
                            control={form.control}
                            name={`items.${index}.sku`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>SKU *</FormLabel>
                                <FormControl>
                                  <Input placeholder="Enter SKU code" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          {/* Category */}
                          <div className="space-y-2">
                            <FormField
                              control={form.control}
                              name={`items.${index}.category`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Category *</FormLabel>
                                  <div className="flex gap-2">
                                    <Select onValueChange={field.onChange} value={field.value || undefined}>
                                      <FormControl>
                                        <SelectTrigger className="flex-1">
                                          <SelectValue placeholder="Select category" />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        {existingCategories.length > 0 ? (
                                          existingCategories.map((category) => (
                                            <SelectItem key={category} value={category}>
                                              {category}
                                            </SelectItem>
                                          ))
                                        ) : (
                                          <div className="py-6 text-center text-sm text-muted-foreground">
                                            No categories found. Click + to add one.
                                          </div>
                                        )}
                                      </SelectContent>
                                    </Select>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => toggleNewCategoryInput(index)}
                                    >
                                      <Plus className="h-4 w-4" />
                                    </Button>
                                  </div>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                            {showNewCategoryInput[index] && (
                              <div className="flex gap-2">
                                <Input
                                  id={`new-category-input-${index}`}
                                  placeholder="Enter new category name"
                                  onKeyPress={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const target = e.target as HTMLInputElement;
                                      if (target.value.trim()) {
                                        handleAddNewCategory(index, target.value);
                                        target.value = '';
                                      }
                                    }
                                  }}
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const input = document.getElementById(`new-category-input-${index}`) as HTMLInputElement;
                                    if (input && input.value.trim()) {
                                      handleAddNewCategory(index, input.value);
                                      input.value = '';
                                    }
                                  }}
                                >
                                  Add
                                </Button>
                              </div>
                            )}
                          </div>

                          {/* Description */}
                          <div className="lg:col-span-2">
                            <FormField
                              control={form.control}
                              name={`items.${index}.description`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Description *</FormLabel>
                                  <FormControl>
                                    <Input placeholder="Enter part description" {...field} />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>

            {/* Material Code */}
            <FormField
              control={form.control}
                            name={`items.${index}.materialCode`}
              render={({ field }) => (
                <FormItem>
                                <FormLabel>Material Code</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter material code" {...field} />
                  </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          {/* Supplier */}
                          <FormField
                            control={form.control}
                            name={`items.${index}.supplier`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Supplier</FormLabel>
                                <FormControl>
                                  <Input placeholder="Enter supplier name" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </>
                      ) : (
                        // EXISTING PART SELECTION (FOR ALL OTHER TRANSACTIONS OR RECEIPT WITH EXISTING PARTS)
                        <div className="lg:col-span-2">
                          <Label className={form.formState.errors.items?.[index]?.partId ? "text-red-500" : ""}>Part *</Label>
                          <Popover 
                            open={partSearchOpen[index] || false} 
                            onOpenChange={(open) => setPartSearchOpen(prev => ({ ...prev, [index]: open }))}
                          >
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  "w-full justify-between",
                                  !form.watch(`items.${index}.partName`) && "text-muted-foreground",
                                  form.formState.errors.items?.[index]?.partId && "border-red-500 focus:ring-red-500 text-red-500"
                                )}
                              >
                                {form.watch(`items.${index}.partName`) || "Select part"}
                                <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[400px] p-0">
                              {/* SAP: the server does the filtering (the catalogue is far larger
                                  than one page), so cmdk must not filter the page again on top.
                                  FMMS: the full list is already loaded, so cmdk filtering is right. */}
                              <Command shouldFilter={partSource !== 'sap'}>
                                <CommandInput
                                  placeholder={partSource === 'sap' ? "Search SAP materials..." : "Search parts..."}
                                  {...(partSource === 'sap'
                                    ? { value: partSearch, onValueChange: setPartSearch }
                                    : {})}
                                />
                                <CommandEmpty>No parts found.</CommandEmpty>
                                <CommandGroup>
                                  <ScrollArea className="h-[200px]">
                                    {filteredParts.map((part) => (
                                      <CommandItem
                                        key={part.id}
                                        onSelect={() => handlePartSelect(index, part)}
                                      >
                                        <div className="flex flex-col w-full">
                                          <div className="flex items-center justify-between">
                                            <span className="font-medium">{part.name}</span>
                                            <Badge variant={part.stockStatus === 'in_stock' ? 'default' : 'destructive'}>
                                              {part.quantity} in stock
                                            </Badge>
                                          </div>
                                          <span className="text-sm text-muted-foreground">
                                            {part.partNumber} - {part.category}
                                          </span>
                                        </div>
                                      </CommandItem>
                                    ))}
                                  </ScrollArea>
                                </CommandGroup>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          {/* The picker is a Popover, not a FormField, so it has no FormMessage —
                              a validation failure only turned the label and border red with no
                              reason given. Surface the message the validator already set. */}
                          {form.formState.errors.items?.[index]?.partId && (
                            <p className="text-xs text-red-600 mt-1">
                              {form.formState.errors.items[index].partId.message as string}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Quantity */}
            <FormField
              control={form.control}
                        name={`items.${index}.quantity`}
              render={({ field }) => (
                <FormItem>
                            <FormLabel>Quantity *</FormLabel>
                  <FormControl>
                              <Input
                                type="number"
                                step="0.01"
                                min="0.01"
                                placeholder="0"
                                value={field.value === 0 ? '' : field.value?.toString() || ''}
                                onChange={(e) => {
                                  const value = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
                                  field.onChange(value);
                                  handleQuantityChange(index, value);
                                }}
                                onBlur={(e) => {
                                  if (e.target.value === '') {
                                    field.onChange(0);
                                  }
                                  field.onBlur();
                                }}
                              />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

                      {/* Unit Cost */}
                      <FormField
                        control={form.control}
                        name={`items.${index}.unitCost`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Unit Cost</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="0.00"
                                value={field.value === 0 ? '' : field.value?.toString() || ''}
                                onChange={(e) => {
                                  const value = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
                                  field.onChange(value);
                                  handleUnitCostChange(index, value);
                                }}
                                onBlur={(e) => {
                                  if (e.target.value === '') {
                                    field.onChange(0);
                                  }
                                  field.onBlur();
                                }}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Notes */}
                      <div className="lg:col-span-3">
                        <FormField
                          control={form.control}
                          name={`items.${index}.notes`}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Notes</FormLabel>
                              <FormControl>
                                <Input placeholder="Item-specific notes" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>

                      {/* Remove Button */}
                      <div className="flex items-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => removeItem(index)}
                          className="w-full"
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Remove
                        </Button>
                      </div>
                    </div>

                    {/* SAP posting details — only for SAP-sourced items */}
                    {partSource === 'sap' && form.watch(`items.${index}.sapMaterial`) && (
                      <div className="mt-3 rounded-md border border-dashed p-3">
                        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="secondary">SAP</Badge>
                          <span>{form.watch(`items.${index}.sapMaterial`)}</span>
                          <span>
                            plant {form.watch(`items.${index}.sapPlant`)} / storage location{' '}
                            {form.watch(`items.${index}.sapStorageLocation`)}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                          {watchedTransactionType === 'receipt' && (
                            <FormField
                              control={form.control}
                              name={`items.${index}.sapPurchaseOrderItem`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>
                                    PO line item
                                    {partSource === 'sap' && <span className="text-destructive"> *</span>}
                                  </FormLabel>
                                  <FormControl>
                                    <Input placeholder="e.g. 10" {...field} value={field.value ?? ''} />
                                  </FormControl>
                                  <p className="text-xs text-muted-foreground">
                                    The line number on the purchase order, unpadded — 10, not 00010.
                                  </p>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          )}
                          <FormField
                            control={form.control}
                            name={`items.${index}.sapOrderUnit`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Unit of measure</FormLabel>
                                <FormControl>
                                  <Input {...field} value={field.value ?? ''} />
                                </FormControl>
                                <p className="text-xs text-muted-foreground">
                                  {watchedTransactionType === 'receipt'
                                    ? `Must match the purchase order's order unit. Defaulted to the material's base unit (${form.watch(`items.${index}.sapBaseUnit`) || '—'}).`
                                    : "The material's base unit in SAP. Sent exactly as shown."}
                                </p>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </div>
                    )}

                    {/* Total Cost Display */}
                    <div className="mt-2 text-right">
                      <span className="text-sm text-muted-foreground">
                        Total: S${((form.watch(`items.${index}.quantity`) || 0) * (form.watch(`items.${index}.unitCost`) || 0)).toFixed(2)}
                      </span>
                    </div>
                  </Card>
                ))}

                {/* Grand Total */}
                <div className="flex justify-end">
                  <Card className="p-4">
                    <div className="text-lg font-semibold">
                      Grand Total: S${totalAmount.toFixed(2)}
                    </div>
                  </Card>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
  );
}
