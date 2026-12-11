import "server-only";
import { notFound } from "next/navigation";
import { EmployeeDetail, HrView } from "@/components/modules/hr";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";

export async function HrData() {
  await requireModule("hr");
  const [employees, leaves] = await Promise.all([db.list("employees"), db.list("leaves")]);
  return (
    <HrView
      // salary is only sent to the individual record view
      employees={employees.map(({ id, name, department, designation, shift, status, joinedOn, attendance }) => ({ id, name, department, designation, shift, status, joinedOn, attendance }))}
      leaves={leaves}
    />
  );
}

export async function EmployeeData({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("hr");
  const { id } = await params;
  const employee = await db.get("employees", id);
  if (!employee) notFound();
  const leaves = (await db.list("leaves")).filter((l) => l.employeeId === id).sort((a, b) => b.from.localeCompare(a.from));
  return <EmployeeDetail employee={employee} leaves={leaves} />;
}
