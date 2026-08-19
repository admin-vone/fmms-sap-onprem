import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

/** "Location Information" incl. the two-party transfer dept flow. VERBATIM from stock-transaction-form.tsx (P8).
 * The transfer branch (source/destination department + free-text destination location) is STOCK-CRITICAL
 * (STATE.md §2): the destination admin must be able to open an incoming transfer. Moved byte-identical. */
interface LocationInformationSectionProps {
  form: any;
  user: any;
  watchedTransactionType: string;
  watchedSourceDepartment: string | undefined;
  typeLabels: any;
  isLoadingDepartments: boolean;
  departmentsData: any;
  locations: any[];
}

export function LocationInformationSection({ form, user, watchedTransactionType, watchedSourceDepartment, typeLabels, isLoadingDepartments, departmentsData, locations }: LocationInformationSectionProps) {
  return (
        <Card>
          <CardHeader>
            <CardTitle>Location Information</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Transfer departments — two-party flow: source admin creates, destination admin approves */}
            {watchedTransactionType === 'transfer' && (
              <>
                <FormField
                  control={form.control}
                  name="sourceDepartment"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>From Department *</FormLabel>
                      {user?.accessLevel === 'super_admin' ? (
                        <Select
                          value={field.value}
                          onValueChange={(value) => {
                            field.onChange(value);
                            // Source location must belong to the chosen department
                            form.setValue('sourceLocation', '');
                            if (form.getValues('destinationDepartment') === value) {
                              form.setValue('destinationDepartment', '');
                            }
                          }}
                          disabled={isLoadingDepartments}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select source department" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {departmentsData?.data?.departments?.map((dept: any) => (
                              <SelectItem key={dept.id} value={dept.name}>
                                {dept.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <div className="flex items-center p-3 bg-muted/50 rounded-md border">
                          <span className="text-foreground">{user?.department || 'Unknown'}</span>
                        </div>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="destinationDepartment"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>To Department *</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={isLoadingDepartments}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select destination department" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {departmentsData?.data?.departments
                            ?.filter((dept: any) => dept.name !== watchedSourceDepartment)
                            .map((dept: any) => (
                              <SelectItem key={dept.id} value={dept.name}>
                                {dept.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}

            {/* Source Location */}
            <FormField
              control={form.control}
              name="sourceLocation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {watchedTransactionType === 'receipt' ? 'Supplier Address' : typeLabels.sourceLabel}
                    {watchedTransactionType === 'transfer' && <span className="text-destructive"> *</span>}
                  </FormLabel>
                  <FormControl>
                    {watchedTransactionType === 'receipt' ? (
                      <Input
                        placeholder="Enter supplier address"
                        {...field}
                      />
                    ) : watchedTransactionType === 'transfer' ? (
                      // Controlled: cleared programmatically when the source department changes
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={!watchedSourceDepartment}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={watchedSourceDepartment
                            ? `Select ${typeLabels.sourceLabel.toLowerCase()}`
                            : 'Select source department first'} />
                        </SelectTrigger>
                        <SelectContent>
                          {locations
                            .filter(location => location.department === watchedSourceDepartment)
                            .map((location, index) => (
                            <SelectItem key={`${location.id}-${location.name}-${index}`} value={location.name}>
                              {location.name} ({location.code})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <SelectTrigger>
                          <SelectValue placeholder={`Select ${typeLabels.sourceLabel.toLowerCase()}`} />
                        </SelectTrigger>
                        <SelectContent>
                          {locations
                            .filter(location =>
                              user?.accessLevel === 'super_admin' ||
                              location.department === user?.department
                            )
                            .map((location, index) => (
                            <SelectItem key={`${location.id}-${location.name}-${index}`} value={location.name}>
                              {location.name} ({location.code})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Destination Location */}
            <FormField
              control={form.control}
              name="destinationLocation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {typeLabels.destinationLabel}
                    {watchedTransactionType === 'transfer' && <span className="text-destructive"> *</span>}
                  </FormLabel>
                  {watchedTransactionType === 'transfer' ? (
                    // Free text: the destination department's locations are not visible to a
                    // source-department admin (/api/locations is department-scoped server-side)
                    <FormControl>
                      <Input
                        placeholder="Enter destination location/store"
                        {...field}
                      />
                    </FormControl>
                  ) : (
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={`Select ${typeLabels.destinationLabel.toLowerCase()}`} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {locations
                          .filter(location =>
                            user?.accessLevel === 'super_admin' ||
                            location.department === user?.department
                          )
                          .map((location, index) => (
                          <SelectItem key={`${location.id}-${location.name}-dest-${index}`} value={location.name}>
                            {location.name} ({location.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>
  );
}
