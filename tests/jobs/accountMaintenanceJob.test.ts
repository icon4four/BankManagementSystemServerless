import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("Account Maintenance Job", function () {
    let sandbox: sinon.SinonSandbox;

    let tableValueStub: sinon.SinonStub;
    let getTableValueStub: sinon.SinonStub;
    let idListStub: sinon.SinonStub;
    let putOperationStub: sinon.SinonStub;
    let updateTableValuesStub: sinon.SinonStub;
    let calculateAverageBalanceStub: sinon.SinonStub;
    let idsStub: sinon.SinonStub;

    let originalEnv: {
        ACCOUNTS_TABLE: string | undefined;
        TRANSACTIONS_TABLE: string | undefined;
        PENDING_MAINTENANCES_TABLE: string | undefined;
    };

    beforeEach(function () {
        originalEnv = {
            ACCOUNTS_TABLE: process.env.ACCOUNTS_TABLE,
            TRANSACTIONS_TABLE: process.env.TRANSACTIONS_TABLE,
            PENDING_MAINTENANCES_TABLE:
                process.env.PENDING_MAINTENANCES_TABLE
        };

        sandbox = sinon.createSandbox();

        process.env.ACCOUNTS_TABLE = "accounts";
        process.env.TRANSACTIONS_TABLE = "transactions";
        process.env.PENDING_MAINTENANCES_TABLE = "pendingmaintenances";

        tableValueStub = sandbox.stub().resolves({ Items: [] });
        getTableValueStub = sandbox.stub().resolves({});
        idListStub = sandbox.stub().resolves({ Items: [] });
        putOperationStub = sandbox.stub().resolves({});
        updateTableValuesStub = sandbox.stub().resolves({});
        calculateAverageBalanceStub = sandbox.stub().resolves(5000);
        idsStub = sandbox.stub().returns(100000000);
    });

    afterEach(function () {
        sandbox.restore();

        if (originalEnv.ACCOUNTS_TABLE === undefined) {
            delete process.env.ACCOUNTS_TABLE;
        } else {
            process.env.ACCOUNTS_TABLE = originalEnv.ACCOUNTS_TABLE;
        }

        if (originalEnv.TRANSACTIONS_TABLE === undefined) {
            delete process.env.TRANSACTIONS_TABLE;
        } else {
            process.env.TRANSACTIONS_TABLE = originalEnv.TRANSACTIONS_TABLE;
        }

        if (originalEnv.PENDING_MAINTENANCES_TABLE === undefined) {
            delete process.env.PENDING_MAINTENANCES_TABLE;
        } else {
            process.env.PENDING_MAINTENANCES_TABLE =
                originalEnv.PENDING_MAINTENANCES_TABLE;
        }
    });

    async function loadJob() {
        return esmock("../../src/jobs/accountMaintenanceJob.js", {
            "../../src/services/dynamodbService.js": {
                tableValue: tableValueStub,
                getTableValue: getTableValueStub,
                IdList: idListStub,
                PutOperation: putOperationStub,
                updateTableValues: updateTableValuesStub
            },
            "../../src/utils/IndexUtils.js": {
                Ids: idsStub
            },
            "../../src/helpers/calculateAverageBalance.js": {
                calculateAverageBalance: calculateAverageBalanceStub
            },
            "../../src/utils/transactionConfigUtil.js": {
                TRANSACTION_CONFIG: {
                    MINIMUM_BALANCE: 3000,
                    ACCOUNT_MAINTENANCE_FEE: 100
                }
            }
        });
    }

    it("should throw when a required table environment variable is missing", async function () {
        delete process.env.ACCOUNTS_TABLE;

        const { runAccountMaintenance } = await loadJob();

        try {
            await runAccountMaintenance();
            expect.fail("Expected the job to throw");
        } catch (error) {
            expect((error as Error).message).to.equal(
                "One or more maintenance table environment variables are missing"
            );
        }
    });

    it("should retrieve active, non-archived accounts", async function () {
        const { runAccountMaintenance } = await loadJob();

        await runAccountMaintenance();

        expect(tableValueStub.calledOnce).to.equal(true);
        expect(tableValueStub.firstCall.args[0]).to.equal("accounts");
        expect(tableValueStub.firstCall.args[1]).to.equal(
            "#status = :active AND #archived = :notArchived"
        );
        expect(tableValueStub.firstCall.args[2]).to.deep.equal({
            ":active": "ACTIVE",
            ":notArchived": false
        });
        expect(tableValueStub.firstCall.args[3]).to.deep.equal({
            "#status": "status",
            "#archived": "account_archived"
        });
    });

    it("should not charge an account whose average balance meets the minimum", async function () {
        tableValueStub.resolves({
            Items: [
                {
                    accountId: 1001,
                    customerId: 2001,
                    balance: 5000,
                    status: "ACTIVE",
                    account_archived: false,
                    createdAt: "2026-10-10T00:00:00.000Z"
                }
            ]
        });
        calculateAverageBalanceStub.resolves(3000);

        const { runAccountMaintenance } = await loadJob();

        await runAccountMaintenance();

        expect(calculateAverageBalanceStub.calledOnce).to.equal(true);
        expect(updateTableValuesStub.called).to.equal(false);
        expect(putOperationStub.called).to.equal(false);
    });

    it("should deduct the maintenance fee and record a transaction", async function () {
        tableValueStub.resolves({
            Items: [
                {
                    accountId: 1001,
                    customerId: 2001,
                    balance: 5000,
                    status: "ACTIVE",
                    account_archived: false,
                    createdAt: "2026-10-10T00:00:00.000Z"
                }
            ]
        });
        calculateAverageBalanceStub.resolves(2000);

        const { runAccountMaintenance } = await loadJob();

        await runAccountMaintenance();

        expect(idListStub.calledOnce).to.equal(true);
        expect(idsStub.calledOnce).to.equal(true);

        expect(updateTableValuesStub.calledOnce).to.equal(true);
        expect(updateTableValuesStub.firstCall.args).to.deep.equal([
            "accounts",
            { accountId: 1001 },
            { balance: 4900 }
        ]);

        expect(putOperationStub.calledOnce).to.equal(true);
        expect(putOperationStub.firstCall.args[0]).to.equal("transactions");
        expect(putOperationStub.firstCall.args[1]).to.include({
            transactionId: 100000000,
            customerId: 2001,
            accountId: 1001,
            transactionType: "MAINTENANCE",
            transactionName: "DEBIT",
            amount: 100,
            status: "SUCCESS"
        });
        expect(putOperationStub.firstCall.args[2]).to.equal("transactionId");
    });

    it("should create a pending maintenance record when the balance is below the fee", async function () {
        tableValueStub.resolves({
            Items: [
                {
                    accountId: 1001,
                    customerId: 2001,
                    balance: 50,
                    status: "ACTIVE",
                    account_archived: false,
                    createdAt: "2026-10-10T00:00:00.000Z"
                }
            ]
        });
        calculateAverageBalanceStub.resolves(2000);
        getTableValueStub.resolves({});

        const { runAccountMaintenance } = await loadJob();

        await runAccountMaintenance();

        expect(
            getTableValueStub.calledOnceWithExactly(
                "pendingmaintenances",
                "accountId",
                1001
            )
        ).to.equal(true);

        expect(putOperationStub.calledOnce).to.equal(true);
        expect(putOperationStub.firstCall.args[1]).to.deep.equal({
            accountId: 1001,
            customerId: 2001,
            amount: 50,
            status: "PENDING"
        });

        expect(updateTableValuesStub.calledOnce).to.equal(true);
        expect(updateTableValuesStub.firstCall.args).to.deep.equal([
            "accounts",
            { accountId: 1001 },
            { balance: -50 }
        ]);

        expect(idListStub.called).to.equal(false);
    });

    it("should add to an existing pending maintenance amount", async function () {
        tableValueStub.resolves({
            Items: [
                {
                    accountId: 1001,
                    customerId: 2001,
                    balance: 50,
                    status: "ACTIVE",
                    account_archived: false,
                    createdAt: "2026-10-10T00:00:00.000Z"
                }
            ]
        });
        calculateAverageBalanceStub.resolves(2000);
        getTableValueStub.resolves({
            Item: {
                accountId: 1001,
                customerId: 2001,
                amount: 25,
                status: "PENDING"
            }
        });

        const { runAccountMaintenance } = await loadJob();

        await runAccountMaintenance();

        expect(updateTableValuesStub.firstCall.args).to.deep.equal([
            "pendingmaintenances",
            { accountId: 1001 },
            { amount: 75, status: "PENDING" }
        ]);
        expect(putOperationStub.called).to.equal(false);
    });

    it("should continue processing other accounts if one account fails", async function () {
        tableValueStub.resolves({
            Items: [
                {
                    accountId: 1001,
                    customerId: 2001,
                    balance: 5000,
                    status: "ACTIVE",
                    account_archived: false,
                    createdAt: "invalid-date"
                },
                {
                    accountId: 1002,
                    customerId: 2002,
                    balance: 5000,
                    status: "ACTIVE",
                    account_archived: false,
                    createdAt: "2026-10-10T00:00:00.000Z"
                }
            ]
        });
        calculateAverageBalanceStub.resolves(2000);

        const { runAccountMaintenance } = await loadJob();

        await runAccountMaintenance();

        expect(calculateAverageBalanceStub.calledOnce).to.equal(true);
        expect(updateTableValuesStub.calledOnce).to.equal(true);
        expect(updateTableValuesStub.firstCall.args[1]).to.deep.equal({
            accountId: 1002
        });
    });

    it("should continue when retrieving accounts returns no Items", async function () {
        tableValueStub.resolves({});

        const { runAccountMaintenance } = await loadJob();

        await runAccountMaintenance();

        expect(calculateAverageBalanceStub.called).to.equal(false);
        expect(updateTableValuesStub.called).to.equal(false);
        expect(putOperationStub.called).to.equal(false);
    });
});