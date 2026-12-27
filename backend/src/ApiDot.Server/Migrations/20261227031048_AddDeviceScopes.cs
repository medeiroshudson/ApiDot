using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ApiDot.Server.Migrations
{
    /// <inheritdoc />
    public partial class AddDeviceScopes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Scopes",
                table: "AgentDevices",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            // Existing tokens were valid for both REST and WebSocket; keep them working
            // instead of falling back to the Ws-only column default.
            migrationBuilder.Sql("UPDATE \"AgentDevices\" SET \"Scopes\" = 3 WHERE \"Scopes\" = 0;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Scopes",
                table: "AgentDevices");
        }
    }
}
