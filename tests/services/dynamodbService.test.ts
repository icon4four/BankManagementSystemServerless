
import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("DynamoDB Service", function () {
    let sandbox: sinon.SinonSandbox;
    let sendStub: sinon.SinonStub;
    let service: any;
    let docClient: any;

    let commands: any;
    let clientConfig: any;
    let documentClientConfig: any;

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        sendStub = sandbox.stub().resolves({
            Items: [],
            Count: 0
        });

        docClient = {
            send: sendStub
        };

        clientConfig = undefined;
        documentClientConfig = undefined;

        class FakeDynamoDBClient {
            constructor(config: any) {
                clientConfig = config;
            }
        }

        class FakeScanCommand {
            input: any;

            constructor(input: any) {
                this.input = input;
            }
        }

        class FakePutCommand {
            input: any;

            constructor(input: any) {
                this.input = input;
            }
        }

        class FakeGetCommand {
            input: any;

            constructor(input: any) {
                this.input = input;
            }
        }

        class FakeQueryCommand {
            input: any;

            constructor(input: any) {
                this.input = input;
            }
        }

        class FakeUpdateCommand {
            input: any;

            constructor(input: any) {
                this.input = input;
            }
        }

        commands = {
            ScanCommand: FakeScanCommand,
            PutCommand: FakePutCommand,
            GetCommand: FakeGetCommand,
            QueryCommand: FakeQueryCommand,
            UpdateCommand: FakeUpdateCommand
        };

        class FakeDynamoDBDocumentClient {
            static from(client: any, config: any) {
                documentClientConfig = {
                    client,
                    config
                };

                return docClient;
            }
        }

        service = await esmock(
            "../../src/services/dynamodbService.js",
            {
                "@aws-sdk/client-dynamodb": {
                    DynamoDBClient: FakeDynamoDBClient
                },
                "@aws-sdk/lib-dynamodb": {
                    DynamoDBDocumentClient: FakeDynamoDBDocumentClient,
                    ...commands
                }
            }
        );
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should initialize DynamoDB document client with removeUndefinedValues", function () {
        expect(service.dynamoDB).to.equal(docClient);

        expect(clientConfig).to.deep.equal({});

        expect(documentClientConfig.config).to.deep.equal({
            marshallOptions: {
                removeUndefinedValues: true
            }
        });
    });

    it("should retrieve projected values using IdList", async function () {
        const result = await service.IdList(
            "customers",
            ["customerId", "firstName"]
        );

        expect(result).to.have.property("Items");

        const command = sendStub.firstCall.args[0];

        expect(command).to.be.instanceOf(commands.ScanCommand);

        expect(command.input).to.deep.equal({
            TableName: "customers",
            ProjectionExpression: "customerId,firstName"
        });
    });

    it("should put an item into DynamoDB using PutOperation", async function () {
        const item = {
            customerId: 1001,
            firstName: "John"
        };

        await service.PutOperation(
            "customers",
            item,
            "customerId"
        );

        const command = sendStub.firstCall.args[0];

        expect(command).to.be.instanceOf(commands.PutCommand);

        expect(command.input).to.deep.equal({
            TableName: "customers",
            Item: item,
            ConditionExpression: "attribute_not_exists(customerId)"
        });
    });

    it("should retrieve table values without optional filters", async function () {
        const expected = { Items: [{ customerId: 1001 }] };

        sendStub.resolves(expected);

        const result = await service.tableValue("customers");

        expect(result).to.equal(expected);

        const command = sendStub.firstCall.args[0];

        expect(command).to.be.instanceOf(commands.ScanCommand);

        expect(command.input).to.deep.equal({
            TableName: "customers",
            FilterExpression: undefined,
            ExpressionAttributeValues: undefined,
            ExpressionAttributeNames: undefined
        });
    });

    it("should retrieve table values with optional filters", async function () {
        const filters = {
            ":status": false
        };

        const names = {
            "#status": "customer_archived"
        };

        await service.tableValue(
            "customers",
            "#status = :status",
            filters,
            names
        );

        const command = sendStub.firstCall.args[0];

        expect(command.input).to.deep.equal({
            TableName: "customers",
            FilterExpression: "#status = :status",
            ExpressionAttributeValues: filters,
            ExpressionAttributeNames: names
        });
    });

    it("should retrieve a table item using getTableValue", async function () {
        const expected = {
            Item: {
                customerId: 1001
            }
        };

        sendStub.resolves(expected);

        const result = await service.getTableValue(
            "customers",
            "customerId",
            1001
        );

        expect(result).to.equal(expected);

        const command = sendStub.firstCall.args[0];

        expect(command).to.be.instanceOf(commands.GetCommand);

        expect(command.input).to.deep.equal({
            TableName: "customers",
            Key: {
                customerId: 1001
            }
        });
    });

    it("should retrieve GSI values without optional filters or pagination", async function () {
        const expected = {
            Items: [{ customerId: 1001 }]
        };

        sendStub.resolves(expected);

        const result = await service.GSItableValues(
            "accounts",
            "CustomerIdIndex",
            "customerId",
            1001
        );

        expect(result).to.equal(expected);

        const command = sendStub.firstCall.args[0];

        expect(command).to.be.instanceOf(commands.QueryCommand);

        expect(command.input).to.deep.equal({
            TableName: "accounts",
            IndexName: "CustomerIdIndex",
            KeyConditionExpression: "customerId = :customerId",
            FilterExpression: undefined,
            ExpressionAttributeNames: undefined,
            ExpressionAttributeValues: {
                ":customerId": 1001
            }
        });
    });

    it("should retrieve GSI values with filters and pagination", async function () {
        const filterValues = {
            ":archived": false
        };

        const exclusiveStartKey = {
            accountId: 2001
        };

        const names = {
            "#archived": "account_archived"
        };

        await service.GSItableValues(
            "accounts",
            "CustomerIdIndex",
            "customerId",
            1001,
            "#archived = :archived",
            filterValues,
            exclusiveStartKey,
            names
        );

        const command = sendStub.firstCall.args[0];

        expect(command.input).to.deep.equal({
            TableName: "accounts",
            IndexName: "CustomerIdIndex",
            KeyConditionExpression: "customerId = :customerId",
            FilterExpression: "#archived = :archived",
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: {
                ":customerId": 1001,
                ":archived": false
            },
            ExclusiveStartKey: exclusiveStartKey
        });
    });

    it("should update table values successfully", async function () {
        const key = {
            accountId: 2001
        };

        const updates = {
            balance: 5000,
            account_archived: false
        };

        await service.updateTableValues(
            "accounts",
            key,
            updates
        );

        const command = sendStub.firstCall.args[0];

        expect(command).to.be.instanceOf(commands.UpdateCommand);

        expect(command.input).to.deep.equal({
            TableName: "accounts",
            Key: key,
            UpdateExpression: "SET #field0 = :value0, #field1 = :value1",
            ExpressionAttributeNames: {
                "#field0": "balance",
                "#field1": "account_archived"
            },
            ExpressionAttributeValues: {
                ":value0": 5000,
                ":value1": false
            },
            ReturnValues: "ALL_NEW"
        });
    });

    it("should throw an error when no update fields are provided", function () {
        expect(() => {
            service.updateTableValues(
                "accounts",
                { accountId: 2001 },
                {}
            );
        }).to.throw("No fields provided for update.");

        expect(sendStub.called).to.equal(false);
    });

    it("should propagate DynamoDB errors from IdList", async function () {
        const error = new Error("DynamoDB scan failed");

        sendStub.rejects(error);

        try {
            await service.IdList("customers", ["customerId"]);
            expect.fail("Expected IdList to reject");
        } catch (err) {
            expect(err).to.equal(error);
        }
    });
});
