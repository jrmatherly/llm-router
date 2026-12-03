import type { AppsGatewayPeople } from "@llmr/core/contracts/app";
import type { AppsGatewaySection } from "../shared/apps-gateway-admin";
import { appsGatewayPeopleNote, appsGatewayPersonUsageLine } from "../shared/apps-gateway-people";
import { AppsGatewayAdminBody, AppsGatewayMuted, AppsGatewaySpent, SectionTitle } from "./apps-gateway-parts";

const headerClass = "whitespace-nowrap px-3 py-2 font-medium";
const cellClass = "whitespace-nowrap px-3 py-2";

export function PeopleSection({ section, who }: { section: AppsGatewaySection<AppsGatewayPeople>; who: string | undefined }) {
  return (
    <div className="space-y-2 text-[12px]">
      <SectionTitle>People</SectionTitle>
      <AppsGatewayAdminBody section={section} who={who}>
        {(people) => {
          const note = appsGatewayPeopleNote(people);
          return (
            <>
              <AppsGatewayMuted>{`What the gateway reports for each person, beside what LLM Router recorded for them since ${people.since.slice(0, 10)}.`}</AppsGatewayMuted>
              {note ? <AppsGatewayMuted>{note}</AppsGatewayMuted> : null}
              {people.rows.length === 0 ? <AppsGatewayMuted>No one has made a request through this gateway in this period.</AppsGatewayMuted> : (
                <div aria-label="People" className="overflow-x-auto rounded-lg border border-border" role="region" tabIndex={0}>
                  <table className="w-full text-left">
                    <thead className="border-b border-border text-muted-foreground">
                      <tr>
                        <th className={headerClass} scope="col">Person</th>
                        <th className={headerClass} scope="col">Groups</th>
                        <th className={headerClass} scope="col">Spend</th>
                        {people.identitySeen ? <th className={headerClass} scope="col">LLM Router</th> : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {people.rows.map((person) => (
                        <tr className="align-top" key={person.userId}>
                          <td className={`${cellClass} font-semibold`}>{person.name || person.email || person.userId}</td>
                          <td className={cellClass}>{person.groups.join(", ")}</td>
                          <td className={cellClass}><AppsGatewaySpent capCents={person.capCents} spentCents={person.spentCents} /></td>
                          {people.identitySeen ? (
                            <td className="min-w-[16rem] px-3 py-2">
                              <div>{appsGatewayPersonUsageLine(person)}</div>
                              {person.usageBy === "email" ? <AppsGatewayMuted>matched by e-mail</AppsGatewayMuted> : null}
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          );
        }}
      </AppsGatewayAdminBody>
    </div>
  );
}
