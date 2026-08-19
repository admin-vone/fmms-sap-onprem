"use client";

import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "@/components/ui/command";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/date-utils";

interface AssetInformationSectionProps {
  form: any;
  assetSearchOpen: boolean;
  setAssetSearchOpen: (open: boolean) => void;
  filteredAssets: any[];
  handleAssetSelect: (asset: any) => void;
  watchedAssetId: any;
  isLoadingTickets: boolean;
  ticketSearchOpen: boolean;
  setTicketSearchOpen: (open: boolean) => void;
  filteredTickets: any[];
  handleTicketSelect: (ticket: any) => void;
}

export function AssetInformationSection({
  form,
  assetSearchOpen,
  setAssetSearchOpen,
  filteredAssets,
  handleAssetSelect,
  watchedAssetId,
  isLoadingTickets,
  ticketSearchOpen,
  setTicketSearchOpen,
  filteredTickets,
  handleTicketSelect,
}: AssetInformationSectionProps) {
  return (
          <Card>
            <CardHeader>
              <CardTitle>Asset Information</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Asset Selection */}
              <div className="space-y-2">
                <Label>Asset</Label>
                <Popover open={assetSearchOpen} onOpenChange={setAssetSearchOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      className={cn(
                        "w-full justify-between",
                        !form.watch("assetName") && "text-muted-foreground"
                      )}
                    >
                      {form.watch("assetName") || "Select asset"}
                      <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[400px] p-0">
                    <Command>
                      <CommandInput placeholder="Search assets..." />
                      <CommandEmpty>No assets found.</CommandEmpty>
                      <CommandGroup>
                        <ScrollArea className="h-[200px]">
                          {filteredAssets.map((asset) => (
                            <CommandItem
                              key={asset.id}
                              onSelect={() => handleAssetSelect(asset)}
                            >
                              <div className="flex flex-col">
                                <span className="font-medium">{asset.name}</span>
                                <span className="text-sm text-muted-foreground">
                                  {asset.type} - {asset.department}
                                </span>
                              </div>
                            </CommandItem>
                          ))}
                        </ScrollArea>
                      </CommandGroup>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Ticket/Work Order Selection */}
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  {watchedAssetId ? 'Related Ticket (Asset-Specific)' : 'Related Ticket (Department)'}
                  {isLoadingTickets && (
                    <Badge variant="outline" className="text-xs">
                      <svg className="animate-spin h-3 w-3 mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Loading...
                    </Badge>
                  )}
                </Label>
                <Popover open={ticketSearchOpen} onOpenChange={setTicketSearchOpen}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              className={cn(
                                "w-full justify-between",
                        !form.watch('workOrderNumber') && "text-muted-foreground"
                      )}
                      disabled={isLoadingTickets}
                    >
                      {form.watch('workOrderNumber') ? (
                        <span className="flex items-center gap-2">
                          <Badge variant="secondary" className="text-xs">
                            {form.watch('workOrderNumber')}
                          </Badge>
                          {filteredTickets.find(t => t.ticketId === form.watch('workOrderNumber'))?.subject || 'Select ticket'}
                        </span>
                      ) : (
                        <span className="flex items-center gap-2">
                          {watchedAssetId ? '🎯 Select ticket for this asset' : '📋 Select ticket from your department'}
                        </span>
                      )}
                              <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                  <PopoverContent className="w-[500px] p-0">
                            <Command>
                      <CommandInput placeholder="Search tickets by ID or subject..." />
                      <CommandEmpty>
                        {isLoadingTickets ? (
                          <div className="py-6 text-center text-sm">
                            <svg className="animate-spin h-5 w-5 mx-auto mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Loading tickets...
                          </div>
                        ) : watchedAssetId ? (
                          <div className="py-6 text-center text-sm">
                            <p className="text-muted-foreground mb-2">No tickets found for this asset</p>
                            <p className="text-xs text-muted-foreground">Try selecting a different asset or leave blank</p>
                          </div>
                        ) : (
                          <div className="py-6 text-center text-sm">
                            <p className="text-muted-foreground mb-2">No tickets found in your department</p>
                            <p className="text-xs text-muted-foreground">Create a ticket first or leave blank</p>
                          </div>
                        )}
                      </CommandEmpty>
                              <CommandGroup>
                        <ScrollArea className="h-[300px]">
                          {filteredTickets.map((ticket) => (
                                    <CommandItem
                              key={ticket.id}
                              onSelect={() => handleTicketSelect(ticket)}
                            >
                              <div className="flex flex-col w-full gap-1">
                                <div className="flex items-center justify-between w-full">
                                  <div className="flex items-center gap-2">
                                    <Badge 
                                      variant={
                                        ticket.status === 'completed' ? 'default' :
                                        ticket.status === 'in-progress' ? 'secondary' :
                                        ticket.status === 'open' ? 'outline' : 'destructive'
                                      }
                                      className="text-xs"
                                    >
                                      {ticket.ticketId}
                                    </Badge>
                                    <Badge 
                                      variant={
                                        ticket.priority === 'critical' ? 'destructive' :
                                        ticket.priority === 'high' ? 'default' :
                                        'outline'
                                      }
                                      className="text-xs"
                                    >
                                      {ticket.priority}
                                          </Badge>
                                        </div>
                                  <Badge variant="outline" className="text-xs">
                                    {ticket.status}
                                  </Badge>
                                </div>
                                <span className="font-medium text-sm">{ticket.subject}</span>
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <span>📅 {formatDate(new Date(ticket.loggedDateTime))}</span>
                                  {ticket.asset && (
                                    <span>• 🔧 {ticket.asset.name}</span>
                                  )}
                                  <span>• 🏢 {ticket.department}</span>
                                </div>
                                      </div>
                                    </CommandItem>
                                  ))}
                                </ScrollArea>
                              </CommandGroup>
                            </Command>
                          </PopoverContent>
                        </Popover>
                {watchedAssetId && filteredTickets.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    ℹ️ Showing {filteredTickets.length} ticket(s) for the selected asset
                  </p>
                )}
                {!watchedAssetId && filteredTickets.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    ℹ️ Showing {filteredTickets.length} ticket(s) from your department. Select an asset to filter tickets.
                  </p>
                )}
                      </div>
          </CardContent>
        </Card>
  );
}
